const { pool } = require('../config/database');
const days=['mon','tue','wed','thu','fri','sat','sun'];
function input(body,weekly){
 const post_code=String(body.post_code??'').trim(), suburb_town=String(body.suburb_town??'').trim();
 if(!/^[0-9]{4}$/.test(post_code)||!suburb_town||suburb_town.length>200)throw Object.assign(new Error('Enter a four-digit postcode and suburb name (up to 200 characters).'),{status:400});
 if(body.run!=null&&(typeof body.run!=='string'||body.run.length>200))throw Object.assign(new Error('Invalid run.'),{status:400});
 for(const k of weekly?days:['is_active'])if(body[k]!=null&&typeof body[k]!=='boolean')throw Object.assign(new Error('Schedule flags must be true or false.'),{status:400});
 return {post_code,suburb_town,run:body.run?.trim()||'',...Object.fromEntries((weekly?days:['is_active']).map(k=>[k,body[k]??!weekly]))};
}
function fail(res,e){const missing=['42P01','42703'].includes(e.code);return res.status(e.status||(e.code==='23505'?409:missing?503:500)).json({error:e.status?e.message:e.code==='23505'?'This suburb already exists for this postcode.':missing?'Run 20261215_postcode_suburbs.sql before using postcode schedules.':'Unable to save or load postcode schedules.'});}
function handlers(weekly){
 const table=weekly?'mealcart_postcode_suburbs':'mealcart_fortnightly_suburbs';
 return {
 list:async(req,res)=>{try{const q=await pool.query(`SELECT * FROM ${table} ORDER BY post_code,suburb_town,id`);res.json({success:true,data:q.rows});}catch(e){fail(res,e);}},
 get:async(req,res)=>{try{const q=await pool.query(`SELECT * FROM ${table} WHERE post_code=$1 ORDER BY suburb_town,id`,[req.params.postCode]);if(!q.rows.length)return res.status(404).json({error:'Schedule not found'});res.json({success:true,data:q.rows[0],suburbs:q.rows});}catch(e){fail(res,e);}},
 create:async(req,res)=>{try{const v=input(req.body,weekly),keys=Object.keys(v);const q=await pool.query(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING *`,Object.values(v));res.status(201).json({success:true,data:q.rows[0]});}catch(e){fail(res,e);}},
 update:async(req,res)=>{try{if(!/^[1-9][0-9]*$/.test(req.params.id||''))return res.status(400).json({error:'Choose a suburb row to edit.'});const v=input(req.body,weekly),keys=Object.keys(v);const q=await pool.query(`UPDATE ${table} SET ${keys.map((k,i)=>k+'=$'+(i+1)).join(',')} WHERE id=$${keys.length+1} RETURNING *`,[...Object.values(v),req.params.id]);if(!q.rows.length)return res.status(404).json({error:'Suburb not found'});res.json({success:true,data:q.rows[0]});}catch(e){fail(res,e);}},
 remove:async(req,res)=>{try{if(!/^[1-9][0-9]*$/.test(req.params.id||''))return res.status(400).json({error:'Choose a suburb row to delete.'});const q=await pool.query(`DELETE FROM ${table} WHERE id=$1 RETURNING id`,[req.params.id]);if(!q.rows.length)return res.status(404).json({error:'Suburb not found'});res.json({success:true});}catch(e){fail(res,e);}}
 };
}
const w=handlers(true);
exports.getWeeklySchedules=w.list;exports.getWeeklySchedule=w.get;exports.createWeeklySchedule=w.create;
exports.updateWeeklySchedule=w.update;exports.deleteWeeklySchedule=w.remove;
// Old postcode-wide writes are refused, so a stale browser cannot edit/delete all suburbs.
exports.retiredWeeklyWrite=(req,res)=>res.status(409).json({error:'Refresh the portal and select the individual suburb to edit or delete.'});

exports.getFortnightlyPostcode=async(req,res)=>{try{const q=await pool.query('SELECT * FROM mealcart_fortnightly_suburbs WHERE id=$1',[req.params.id]);if(!q.rows.length)return res.status(404).json({error:'Suburb not found'});res.json({success:true,data:q.rows[0]});}catch(e){fail(res,e);}};

// Get all fortnightly dates
exports.getFortnightlyDates = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM shepparton_echuca_dates ORDER BY delivery_date ASC'
    );
    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('❌ Get fortnightly dates error:', error);
    res.status(500).json({
      error: 'Failed to get fortnightly dates',
      details: error.message
    });
  }
};

// Get single fortnightly date
exports.getFortnightlyDate = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM shepparton_echuca_dates WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Date not found' });
    }
    
    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('❌ Get fortnightly date error:', error);
    res.status(500).json({
      error: 'Failed to get fortnightly date',
      details: error.message
    });
  }
};

// Create fortnightly date
exports.createFortnightlyDate = async (req, res) => {
  try {
    const { delivery_date, year, week_number, is_active } = req.body;

    if (!delivery_date) {
      return res.status(400).json({ error: 'Delivery date is required' });
    }

    // Check if already exists
    const existing = await pool.query(
      'SELECT id FROM shepparton_echuca_dates WHERE delivery_date = $1',
      [delivery_date]
    );
    
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Date already exists' });
    }

    const result = await pool.query(
      `INSERT INTO shepparton_echuca_dates 
       (delivery_date, year, week_number, is_active)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [delivery_date, year || new Date(delivery_date).getFullYear(), 
       week_number || 1, is_active !== undefined ? is_active : true]
    );

    console.log(`✅ Created fortnightly date: ${delivery_date}`);
    res.status(201).json({
      success: true,
      message: 'Fortnightly date created successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('❌ Create fortnightly date error:', error);
    res.status(500).json({
      error: 'Failed to create fortnightly date',
      details: error.message
    });
  }
};

// Update fortnightly date
exports.updateFortnightlyDate = async (req, res) => {
  try {
    const { id } = req.params;
    const { delivery_date, year, week_number, is_active } = req.body;

    const result = await pool.query(
      `UPDATE shepparton_echuca_dates 
       SET delivery_date = $1, year = $2, week_number = $3, is_active = $4
       WHERE id = $5
       RETURNING *`,
      [delivery_date, year || new Date(delivery_date).getFullYear(), 
       week_number || 1, is_active !== undefined ? is_active : true, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Date not found' });
    }

    console.log(`✅ Updated fortnightly date ID: ${id}`);
    res.json({
      success: true,
      message: 'Fortnightly date updated successfully',
      data: result.rows[0]
    });
  } catch (error) {
    console.error('❌ Update fortnightly date error:', error);
    res.status(500).json({
      error: 'Failed to update fortnightly date',
      details: error.message
    });
  }
};

// Delete fortnightly date
exports.deleteFortnightlyDate = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      'DELETE FROM shepparton_echuca_dates WHERE id = $1 RETURNING id',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Date not found' });
    }

    console.log(`✅ Deleted fortnightly date ID: ${id}`);
    res.json({
      success: true,
      message: 'Fortnightly date deleted successfully'
    });
  } catch (error) {
    console.error('❌ Delete fortnightly date error:', error);
    res.status(500).json({
      error: 'Failed to delete fortnightly date',
      details: error.message
    });
  }
};
const f=handlers(false);
exports.getFortnightlyPostcodes=f.list;exports.createFortnightlyPostcode=f.create;
exports.updateFortnightlyPostcode=f.update;exports.deleteFortnightlyPostcode=f.remove;
