const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function guard(){const calls=[],m={exports:{}};vm.runInNewContext(fs.readFileSync('src/services/selectedSuburbService.js','utf8'),{module:m,exports:m.exports,require:()=>({validatePostCode:async(...args)=>{calls.push(args);return {isValid:args[1]==='2026-12-21',message:'Unavailable on selected date'};}}),Error});return {...m.exports,calls};}
test('new booking contract requires selected suburb and validates before persisting the two existing suburb fields',async()=>{
 const h=guard();await assert.rejects(h.assertSelectedSuburb({validate_suburb:true},'postal_code','date'),/Select a suburb/);
 await assert.rejects(h.assertSelectedSuburb({validate_suburb:true,suburb:'Cranbourne',postal_code:'3977',date:'2026-12-20'},'postal_code','date'),/Unavailable/);
 const delivery={validate_suburb:true,suburb:' Cranbourne ',postal_code:'3977',date:'2026-12-21'};await h.assertSelectedSuburb(delivery,'postal_code','date');assert.equal(delivery.address_2,'Cranbourne');assert.equal(h.calls.at(-1)[0],'3977');assert.equal(h.calls.at(-1)[2],' Cranbourne ');
 const collection={validate_suburb:true,suburb:'Cranbourne',postcode:'3977',scheduled_date:'2026-12-21'};await h.assertSelectedSuburb(collection,'postcode','scheduled_date');assert.equal(collection.city,'Cranbourne');const n=h.calls.length;await h.assertSelectedSuburb({postcode:'3977'},'postcode','scheduled_date');assert.equal(h.calls.length,n);
});
test('both single-create endpoints reject an unavailable selected suburb before resolving customers or inserting',async()=>{
 for(const [file,fn] of [['jobController.js','createJob'],['collectionController.js','createCollection']]){
  const m={exports:{}};let attempts=0;
  vm.runInNewContext(fs.readFileSync('src/controllers/'+file,'utf8'),{module:m,exports:m.exports,require:id=>id==='../config/database'?{pool:{}}:id==='../utils/helpers'?{}:id==='../services/selectedSuburbService'?{assertSelectedSuburb:async()=>{throw Object.assign(new Error('Unavailable suburb'),{status:400});}}:id==='../services/bulkBookingService'?{upload:()=>()=>{}}:id.includes('database')?{}:{create:()=>{attempts++;throw Error('Should not insert');}},console,Error});
  const response={status(n){this.code=n;return this;},json(v){this.data=v;return this;}};await m.exports[fn]({body:{validate_suburb:true,suburb:'Blocked'}},response);assert.equal(response.code,400);assert.equal(attempts,0);assert.match(response.data.error,/Unavailable suburb/);
 }
});
