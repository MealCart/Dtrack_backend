const { pool, scope, array, httpError } = require('./databaseBookingService');

function bookingType(req, fallback = 'delivery') {
  const type = req.query?.type ?? fallback;
  if (!['delivery', 'collection'].includes(type)) throw httpError(400, 'Booking type must be delivery or collection');
  return type;
}

// Match the row shown in the portal, never an arbitrary duplicate DO number.
async function mutationRow(req, reference, type, client) {
  if (typeof reference !== 'string' || !reference.trim()) throw httpError(400, 'Booking reference is required');
  const params = [reference];
  let where = scope(req, params);
  if (req.query?.id !== undefined) {
    if (!/^[1-9]\d*$/.test(String(req.query.id))) throw httpError(400, 'A valid booking ID is required');
    params.push(String(req.query.id));
    where += ` AND id::text = $${params.length}`;
  }
  const table = type === 'collection' ? 'collections' : 'jobs';
  const rows = (await client.query(`SELECT * FROM ${table} WHERE do_number = $1${where} ORDER BY id DESC LIMIT 2 FOR UPDATE`, params)).rows;
  if (!rows.length) throw httpError(404, 'Booking not found. Refresh the Jobs page.');
  if (rows.length > 1) throw httpError(409, 'This reference matches multiple bookings. Refresh and select the specific booking.');
  return rows[0];
}

function notificationEmail(input) {
  const supplied = ['notify_email', 'recipient_email'].filter(key => input[key] !== undefined);
  if (!supplied.length) return undefined;
  const normalized = supplied.map(key => {
    const value = input[key];
    if (value !== null && typeof value !== 'string') throw httpError(400, 'Enter a valid recipient notification email');
    const email = (value ?? '').trim();
    if (email && (email.length > 254 || !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(email))) {
      throw httpError(400, 'Enter one valid recipient notification email, or leave it blank to remove it');
    }
    return email;
  });
  if (new Set(normalized).size > 1) throw httpError(400, 'Conflicting recipient email values');
  return normalized[0] || null;
}

async function deleteBooking(req, reference, type = 'delivery') {
  if (req.user?.role !== 'admin') throw httpError(403, 'Only administrators can delete jobs');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '5s'");
    // Acquire route locks before booking locks, as the driver proof flow does.
    // Serialize the assignment check with route creation, transfer and removal.
    await client.query('LOCK TABLE route_plans IN SHARE ROW EXCLUSIVE MODE');
    const row = await mutationRow(req, reference, type, client);
    const stopId = `STP-${type === 'collection' ? 'C' : 'J'}${row.id}`;
    const tokens = [stopId, String(row.id), row.do_number];
    const routes = (await client.query(`SELECT public_id AS reference,
        to_char(plan_date, 'YYYY-MM-DD') AS date, status
      FROM route_plans p
      WHERE COALESCE(p.job_ids, '{}'::text[]) && $1::text[]
         OR EXISTS (
           SELECT 1 FROM jsonb_array_elements(
             CASE WHEN jsonb_typeof(p.stop_arrivals) = 'array' THEN p.stop_arrivals ELSE '[]'::jsonb END
           ) s WHERE s->>'stopId' = ANY($1::text[])
             OR s->>'do_number' = $2 OR s->>'doNumber' = $2 OR s->>'orderRef' = $2
         )
      ORDER BY plan_date, public_id`, [tokens, row.do_number])).rows;
    if (routes.length) {
      const summary = routes.map(route => `${route.reference} (${route.date})`).join(', ');
      throw Object.assign(httpError(409, `This job is assigned to ${summary}. Remove the stop from the route in Route Planner and recalculate and save the route before deleting the job.`), {
        code: 'JOB_ASSIGNED_TO_ROUTE', routes,
      });
    }
    const receiptTable = type === 'collection' ? 'mealcart_collection_completions' : 'mealcart_delivery_completions';
    const receiptColumn = type === 'collection' ? 'collection_id' : 'job_id';
    const hasReceipt = (await client.query(`SELECT 1 FROM ${receiptTable} WHERE ${receiptColumn} = $1 LIMIT 1`, [row.id])).rows.length > 0;
    if (hasReceipt || ['completed', 'delivered', 'in_progress', 'in_transit', 'dispatched'].includes(String(row.status).toLowerCase()) ||
        array(row.completion_photos).length || row.completion_signature_url || row.completion_recorded_at) {
      throw httpError(409, 'Active or completed jobs and jobs with delivery proof cannot be deleted. Their delivery history must be retained.');
    }
    const table = type === 'collection' ? 'collections' : 'jobs';
    const deleted = await client.query(`DELETE FROM ${table} WHERE id = $1 AND do_number = $2 RETURNING id, do_number`, [row.id, row.do_number]);
    if (!deleted.rows.length) throw httpError(409, 'Booking changed. Refresh before deleting.');
    await client.query('COMMIT');
    return { success: true, source: 'database', message: 'Job deleted', data: { ...deleted.rows[0], type } };
  } catch (error) {
    await client.query('ROLLBACK');
    if (['42P01', '42703'].includes(error.code)) throw httpError(503, 'Cannot verify route assignments or delivery history. Check the shared database and completion migrations before deleting.');
    if (['55P03', '40P01'].includes(error.code)) throw httpError(503, 'Routes are being updated. Refresh and retry deletion.');
    if (error.code === '23503') throw httpError(409, 'This job has linked records and cannot be deleted.');
    throw error;
  } finally { client.release(); }
}

module.exports = { bookingType, mutationRow, notificationEmail, deleteBooking };
