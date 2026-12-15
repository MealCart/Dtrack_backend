const {test}=require('node:test'),assert=require('node:assert/strict');
const {addressFor,parseBookingLocation}=require('../src/services/bookingLocationService');
const delivery=()=>({address_1:' 12 Main  Street ',address:'12 Main Street, Cranbourne',suburb:'Cranbourne',state:'VIC',postal_code:'3977',country:'Australia',require_location_choice:true});
test('location is address-bound, explicitly confirmed, numeric and bounded; zero coordinates are valid',()=>{
 const body=delivery(),address=addressFor(body,false),choice={mode:'pin',address,latitude:-38.1,longitude:145.2,confirmed:true};body.location_choice=choice;
 const pin=parseBookingLocation(body);assert.equal(pin.latitude,-38.1);assert.equal(pin.geocode_status,'success');assert.equal(pin.geocoded_address,'12 Main Street, Cranbourne, VIC, 3977, Australia');assert(!isNaN(new Date(pin.geocoded_at)));
 for(const bad of [{confirmed:false},{latitude:91},{longitude:-181},{latitude:'-38.1'},{longitude:null},{latitude:NaN},{longitude:Infinity},{address:'Old address'},{mode:'invalid'}]){body.location_choice={...choice,...bad};assert.throws(()=>parseBookingLocation(body),e=>e.status===400);}
 body.location_choice={...choice,latitude:0,longitude:0};assert.equal(parseBookingLocation(body).longitude,0);
 body.location_choice={mode:'address_only',address};assert.equal(parseBookingLocation(body),null);
 delete body.location_choice;assert.throws(()=>parseBookingLocation(body),/Confirm/);delete body.require_location_choice;assert.equal(parseBookingLocation(body),null);
});
test('collection address uses selected suburb and collection postcode for stale-pin detection',()=>{
 const body={collection_address:'12 Main Street',suburb:'Cranbourne',city:'Cranbourne',state:'VIC',postcode:'3977',country:'Australia',require_location_choice:true};body.location_choice={mode:'pin',address:addressFor(body,true),latitude:-38.1,longitude:145.2,confirmed:true};assert.equal(parseBookingLocation(body,true).latitude,-38.1);body.suburb='Another Suburb';assert.throws(()=>parseBookingLocation(body,true),/address changed/);
});

test('later address edits invalidate saved coordinates, while date/email changes preserve them',()=>{
 const {invalidateChangedLocation}=require('../src/services/bookingLocationService');
 const row={delivery_address:'12 Main Street',postcode:'3977',latitude:-38.1,longitude:145.2,geocode_status:'success'};
 const contact=new Map([['recipient_email','new@example.test'],['scheduled_date','2026-12-17']]);invalidateChangedLocation(contact,row);assert.equal(contact.has('latitude'),false);
 const same=new Map([['delivery_address',' 12 MAIN Street ']]);invalidateChangedLocation(same,row);assert.equal(same.has('latitude'),false);
 const changed=new Map([['delivery_address','99 Main Street']]);invalidateChangedLocation(changed,row);assert.equal(changed.get('latitude'),null);assert.equal(changed.get('geocode_status'),null);assert.equal(changed.get('longitude'),null);
});
