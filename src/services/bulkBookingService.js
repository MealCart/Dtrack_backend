const xlsx = require('xlsx');
const { pool } = require('../config/database');
const postcodeAvailability = require('./postCodeValidationService');
const { parseBookingLocation } = require('./bookingLocationService');
const { assertManifestDateAllowed } = require('./manifestValidationService');
const Job = require('../models/Job');
const Collection = require('../models/Collection');
const { resolveCustomer } = require('./bookingCustomerService');
const { getValidDate, generateBarcodes } = require('../utils/helpers');
const { normalizeAustralianPhone } = require('../utils/australianPhone');
const value = (row, ...keys) => {
  for (const key of keys) {
    const actual = Object.keys(row).find(header => header.toLowerCase() === key.toLowerCase());
    if (actual && row[actual] !== '' && row[actual] != null) return row[actual];
  }
  return '';
};
exports.upload = (collection, validateOnly = false) => async (req, res) => {
  let client;
  try {
    const customer = await resolveCustomer(req);
    if (!req.file?.buffer) return res.status(400).json({ error: 'Please select an Excel file' });
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const matrix = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const headerIndex = matrix.findIndex(row => row.some(cell => /^(?:d\.?o\.?\s*(?:no\.?|number)|tracking no\.?|order no\.?)$/i.test(String(cell).trim())));
    if (headerIndex < 0) return res.status(400).json({ error: 'No header row with D.O. No. found in Excel file' });
    const headers = matrix[headerIndex].map(cell => String(cell).trim());
    if(new Set(headers.filter(Boolean).map(h=>h.toLowerCase())).size!==headers.filter(Boolean).length)return res.status(400).json({created:0,error:'Duplicate column names in manifest'});
    const rows = matrix.slice(headerIndex + 1).map((cells, index) => ({ excelRow: headerIndex + index + 2, row: Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ''])) })).filter(({ row }) => Object.values(row).some(cell => String(cell).trim()));
    if (!rows.length || rows.length > 500) return res.status(400).json({ error: 'Upload must contain between 1 and 500 bookings' });
    const dateMap = {};
    if (req.body.parsedData) {
      let parsed;
      try { parsed = JSON.parse(req.body.parsedData); } catch { return res.status(400).json({ error: 'Invalid parsed date data' }); }
      if (Array.isArray(parsed)) for (const row of parsed) if (row.doNumber && row.date) dateMap[String(row.doNumber).trim()] = row.date;
    }
    const errors = [], prepared = [], seen = new Set();
    for (const { row, excelRow } of rows) {
      const doNumber = String(value(row, 'D.O. No.', 'D.O. No', 'DO No', 'DO Number', 'Tracking No.', 'Order No.')).trim();
      const address1 = String(value(row, 'Address 1', 'Address', 'Delivery Address', 'Collection Address', 'Pickup Address')).trim();
      const recipient = String(value(row, collection ? 'Collect From' : 'Deliver to', 'Deliver To', 'Collect From', 'Recipient', ...(collection ? ['Customer'] : []), 'deliver_to_collect_from')).trim();
      const rowErrors = [];
      if (!doNumber) rowErrors.push('Missing D.O. No.');
      if (!address1) rowErrors.push('Missing Address');
      if (!recipient) rowErrors.push(collection ? 'Missing Collect From' : 'Missing Deliver to');
      if (seen.has(doNumber)) rowErrors.push('Duplicate D.O. No. within this file');
      seen.add(doNumber);
      let phone = '';
      try { phone = normalizeAustralianPhone(value(row, 'Phone No.', 'Phone', 'Contact Number', 'Phone Number')); } catch (error) { rowErrors.push(`Phone: ${error.message}`); }
      const email = String(value(row, 'Notify Email', 'Notify email', 'Email', 'Customer Email')).trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) rowErrors.push('Notify Email must be a valid email address');
      try{require('../utils/bookingType')(value(row,collection?'Collection Type':'Delivery Type',collection?'Job type':'Service Type'));}catch(error){rowErrors.push(error.message);}
      const countRaw = value(row, 'No. of Shipping Labels', 'Cartons', 'Boxes');
      const boxes = countRaw === '' ? 1 : Number(countRaw);
      if (!Number.isInteger(boxes) || boxes < 1 || boxes > 1000) rowErrors.push('Shipping label count must be a whole number between 1 and 1000');
      const rawDate=value(row, 'Date', 'Processing Date', 'Scheduled Date', 'Collection Date', 'Pickup Date');
      const date = dateMap[doNumber] || (String(rawDate).trim()?getValidDate(rawDate):'');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) rowErrors.push('Invalid scheduled date');
      const address2 = String(value(row, 'Address 2', 'Address Line 2')).trim();
      const city = String(value(row, 'Suburb', 'Town', 'City', 'Address 2', 'Address Line 2')).trim();
      const state = String(value(row, 'State','Province','Region'));
      const postcode = String(value(row, 'Postal Code', 'Postcode', 'Zip', 'Zip Code')).trim().padStart(4,'0');
      const country = String(value(row, 'Country','Nation') || 'Australia');
      if(!/^\d{4}$/.test(postcode)||postcode==='0000')rowErrors.push('A valid four-digit postcode is required');
      if(!city)rowErrors.push('Suburb is required');
      try{assertManifestDateAllowed(String(date));}catch(error){rowErrors.push(error.message);}
      const street = [address1, address2 && address2.trim().toLowerCase()!==city.toLowerCase()?address2:''].filter(Boolean).join(', ');
      const address = [street, city, state, postcode, country].filter(Boolean).join(', ');
      let location=null;
      try{
        const mode=String(value(row,'Mealcart Location Mode'));
        if(mode){
          const binding={address_1:street,collection_address:street,suburb:city,city,state,postal_code:postcode,postcode,country,require_location_choice:true};
          const latitude=value(row,'Latitude'),longitude=value(row,'Longitude');
          binding.location_choice={mode,address:String(value(row,'Mealcart Location Address')),confirmed:/^(true|yes|1)$/i.test(String(value(row,'Location Confirmed'))),latitude:latitude===''?null:Number(latitude),longitude:longitude===''?null:Number(longitude)};
          location=parseBookingLocation(binding,collection);
        }
      }catch(error){rowErrors.push(error.message);}
      if(rowErrors.length){errors.push({row:excelRow,doNumber,errors:rowErrors});continue;}

      const common = {
        ...(location||{}),
        do_number: doNumber, recipient_name: recipient, recipient_phone: phone, recipient_email: email || null,
        postcode, city, state, country, scheduled_date: date, special_instructions: String(value(row, 'Instructions', 'Special Instructions', 'Note', 'Remarks')),
        group_id: null, group_name: null, detrack_id: null, status: 'pending', source: 'customer', user_id: customer.id, _excelRow:excelRow
      };
      const company = String(value(row, 'Company Name', 'Company', 'Business Name'));
      prepared.push(collection ? { ...common, recipient_company: company, collection_address: address, collection_type: value(row, 'Collection Type', 'Job type') || 'Home Collection', time_window: value(row, 'Time Window') || '07:00-18:00', tracking_link: '', verification_code: '' } : {
        ...common, delivery_type: value(row, 'Delivery Type', 'Service Type') || 'Home Delivery', customer_name: recipient, customer_company: company, phone, delivery_address: address, boxes, weight: Number(value(row, 'Weight', 'Kg', 'Kgs')) || 0,
        contents: String(value(row, 'Contents', 'Instructions')), barcodes: generateBarcodes(doNumber, boxes), pickup_address: '', address_1: street, address_2: city
      });
    }
    if (errors.length && !validateOnly) return res.status(400).json({ error: errors.map(item => `Row ${item.row} (${item.doNumber || 'Unknown DO'}): ${item.errors.join('; ')}`).join('\n'), errors, validationErrors: errors });
    const Model = collection ? Collection : Job;
    client=await pool.connect();await client.query('BEGIN');
    // Serialise uploads with ordinary inserts so duplicate checks cannot race.
    await client.query(`LOCK TABLE ${collection?'collections':'jobs'} IN SHARE ROW EXCLUSIVE MODE`);
    await client.query('LOCK TABLE mealcart_postcode_suburbs, mealcart_fortnightly_suburbs, shepparton_echuca_dates IN SHARE MODE');
    const availabilityCache=new Map();
    for(const row of prepared){
      const key=JSON.stringify([row.postcode,row.city,row.scheduled_date]);let result=availabilityCache.get(key);
      if(!result){result=await postcodeAvailability.validatePostCode(row.postcode,String(row.scheduled_date),row.city,client);availabilityCache.set(key,result);}
      if(!result.isValid)errors.push({row:row._excelRow,doNumber:row.do_number,errors:[result.message]});
    }
    const duplicates=await Model.checkDoNumbersExists(rows.map(({row})=>String(value(row,'D.O. No.','D.O. No','DO No','DO Number','Tracking No.','Order No.')).trim()).filter(Boolean),client);
    const duplicateDoNumbers=Object.keys(duplicates).filter(key=>duplicates[key]);
    for(const {row,excelRow} of rows){const doNumber=String(value(row,'D.O. No.','D.O. No','DO No','DO Number','Tracking No.','Order No.')).trim();if(duplicateDoNumbers.includes(doNumber))errors.push({row:excelRow,doNumber,errors:['This DO number already exists in the database. Use a unique DO number.']});}
    if(errors.length){await client.query('ROLLBACK');return res.status(duplicateDoNumbers.length?409:400).json({created:0,error:'Manifest validation failed. No bookings were saved.',errors,validationErrors:errors,duplicateDoNumbers});}
    if(validateOnly){await client.query('ROLLBACK');return res.json({success:true,validated:true,created:0,total:prepared.length,errors:[]});}
    const results=[];
    for(const row of prepared){
      const saved=await Model.create(row,client);
      results.push({id:saved.id,do_number:row.do_number,status:'success',customer_id:saved.user_id,recipient_email:row.recipient_email,boxes:row.boxes||1,barcodes:row.barcodes||generateBarcodes(row.do_number,1)});
    }
    await client.query('COMMIT');
    return res.json({success:true,total:prepared.length,created:results.length,failed:0,results,failedJobs:[],validationErrors:[],labels:[]});
  }catch(error){
    if(client)await client.query('ROLLBACK').catch(()=>{});
    return res.status(error.status||(error.code==='23505'?409:500)).json({created:0,error:error.status?error.message:'The manifest could not be saved. No bookings were committed.',details:error.message,code:error.code});
  }finally{client?.release();}
};
