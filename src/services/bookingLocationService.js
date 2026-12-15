const addressFor=(body,collection)=>[
 collection?body.collection_address:(body.address_1||body.address),
 body.suburb||(collection?body.city:body.address_2),body.state,
 collection?body.postcode:body.postal_code,body.country||'Australia'
].map(p=>String(p||'').trim().replace(/\s+/g,' ')).filter(Boolean).join(', ');
const bad=message=>Object.assign(new Error(message),{status:400,code:'INVALID_BOOKING_LOCATION'});
exports.addressFor=addressFor;
exports.parseBookingLocation=(body,collection=false)=>{
 const choice=body.location_choice;
 if(!body.require_location_choice&&choice===undefined)return null; // existing integrations keep address fallback
 if(!choice||typeof choice!=='object'||Array.isArray(choice))throw bad('Confirm the booking location on the map.');
 const address=addressFor(body,collection);
 if(typeof choice.address!=='string'||choice.address!==address)throw bad('The address changed. Locate and confirm the new address on the map.');
 if(choice.mode==='address_only')return null;
 if(choice.mode!=='pin'||choice.confirmed!==true)throw bad('Confirm the map pin before saving.');
 const {latitude,longitude}=choice;
 if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw bad('Invalid map coordinates. Choose a valid location.');
 return {latitude,longitude,geocode_status:'success',geocoded_at:new Date().toISOString(),geocoded_address:address};
};
// A subsequent address correction must not retain a confirmed pin for the old address.
exports.invalidateChangedLocation=(values,row)=>{
 const addressFields=['delivery_address','collection_address','address_1','address_2','city','state','postcode','country'];
 const normalize=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase();
 if(addressFields.some(key=>values.has(key)&&normalize(values.get(key))!==normalize(row[key])))
  for(const key of ['latitude','longitude','geocode_status','geocoded_at','geocoded_address'])values.set(key,null);
};
