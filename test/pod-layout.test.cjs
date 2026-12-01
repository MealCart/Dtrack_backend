const {test}=require('node:test'),assert=require('node:assert/strict');
const {PDFDocument}=require('pdf-lib');
const {renderPod}=require('../src/services/podLayout');
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
const base={status:'completed',do_number:'POD-LAYOUT-TEST',pod_type:'delivery',recipient_name:'Zoë André',delivery_address:'20 Greens Road',city:'Dandenong South',state:'VIC',postcode:'3175',scheduled_date:'2026-12-01',completion_driver_name:'Test Driver',completion_driver_id:'DRV-01',completion_route_id:'RP-0034',completion_stop_seq:1,completion_recorded_at:'2026-12-01T04:00:00Z',completion_receipt_id:'12345678-1234-4123-8123-123456789012',completion_metadata:{signatureRole:'customer',recipientName:'Zoë André',temperatureRequired:true,temperatureCelsius:0,scanMode:'without_scanning'}};
const media=(kind,index=0)=>({kind,index,bytes:image});
test('six delivery photos plus temperature and signature fit into three A4 pages',async()=>{
 const bytes=await renderPod(base,[...Array.from({length:6},(_,i)=>media('photo',i)),media('temperature'),media('signature')]);const doc=await PDFDocument.load(bytes);assert.equal(doc.getPageCount(),3);for(const page of doc.getPages()){assert.equal(page.getWidth(),595.28);assert.equal(page.getHeight(),841.89);}
});
test('a historical record without evidence stays a one-page summary',async()=>{
 const doc=await PDFDocument.load(await renderPod({...base,completion_metadata:{}},[]));assert.equal(doc.getPageCount(),1);
});
test('long instructions and recipient details continue to extra pages instead of being dropped',async()=>{
 const doc=await PDFDocument.load(await renderPod({...base,recipient_name:'Very long customer name '.repeat(20),delivery_address:'A long address detail '.repeat(100),contents:'Shipment content '.repeat(80),special_instructions:'Keep this instruction visible. '.repeat(800)+'END OF SAVED INSTRUCTIONS'},[media('photo'),media('signature')]));assert(doc.getPageCount()>4);
});
test('invalid evidence bytes fail rather than producing a partial proof document',async()=>{
 await assert.rejects(renderPod(base,[{kind:'temperature',bytes:Buffer.from('not an image')}]),/JPEG or PNG/);
});
