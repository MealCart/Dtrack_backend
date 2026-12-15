// Optional PostgreSQL integration check: npm install --no-save @electric-sql/pglite
// Then: node --test test/integration-postcode-suburbs.cjs (providers are never called).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
function load(file,db){const m={exports:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/',file),'utf8'),{module:m,exports:m.exports,require:id=>id==='../config/database'?{pool:db}:require(id),console:{log(){},error(){}},Date,Set});return m.exports;}
async function call(fn,req={}){const res={code:200,status(n){this.code=n;return this;},json(data){this.data=data;return this;}};await fn({params:{},body:{},query:{},...req},res);return res;}
test('migration unifies suburbs; CRUD isolates rows; lookup and booking share days; reruns preserve edits/deletes',async()=>{
 const db=new PGlite();try{
 await db.exec(`CREATE TABLE postcode_schedules(post_code text PRIMARY KEY,suburb_town text,run text,mon boolean,tue boolean,wed boolean,thu boolean,fri boolean,sat boolean,sun boolean);
 INSERT INTO postcode_schedules VALUES('3977','Cranbourne West','Metro',true,true,true,true,true,true,false);
 CREATE TABLE meal_cart_delivery(post_code text,suburb_town text,region text,run_name text,delivery_mon boolean,delivery_tue boolean,delivery_wed boolean,delivery_thu boolean,delivery_fri boolean,delivery_sat boolean,delivery_sun boolean);
 INSERT INTO meal_cart_delivery SELECT '3977',name,'Metro','Metro',true,true,true,true,true,true,false FROM unnest(ARRAY['Cannons Creek','Cranbourne','Cranbourne North','Cranbourne South','Devon Meadows','Five Ways','Cranbourne West']) name;
 UPDATE meal_cart_delivery SET delivery_sun=true WHERE suburb_town='Cranbourne West';
 CREATE TABLE fortnightly_delivery_dates(delivery_date date,year integer,week_number integer,is_active boolean);
 INSERT INTO fortnightly_delivery_dates VALUES('2099-01-21',2099,3,true);
 CREATE TABLE shepparton_echuca_postcodes(id serial PRIMARY KEY,post_code text UNIQUE,suburb_town text,run text,is_active boolean);
 INSERT INTO shepparton_echuca_postcodes(post_code,suburb_town,run,is_active) VALUES('3630','Shepparton','Regional',true);
 CREATE TABLE shepparton_echuca_dates(id serial PRIMARY KEY,delivery_date date,year integer,week_number integer,is_active boolean);
 INSERT INTO shepparton_echuca_dates(delivery_date,year,week_number,is_active) VALUES('2099-01-07',2099,1,true);`);
 const migration=fs.readFileSync(path.join(__dirname,'../migrations/20261215_postcode_suburbs.sql'),'utf8');await db.exec(migration);
 const admin=load('controllers/postcodeManagementController.js',db),lookup=load('controllers/postcodeLookupController.js',db),validation=load('services/postCodeValidationService.js',db);
 let result=await call(admin.getWeeklySchedules);assert.equal(result.data.data.length,7);assert.equal((await call(lookup.getPostcodeSchedule,{params:{postCode:'3977'}})).data.suburbs.length,7);
 const saved=await call(admin.createWeeklySchedule,{body:{post_code:'3977',suburb_town:'New Test Suburb',run:'New Run',sun:true}});assert.equal(saved.code,201);const id=saved.data.data.id;
 assert.equal((await call(admin.createWeeklySchedule,{body:{post_code:'3977',suburb_town:' new test suburb '}})).code,409);
 assert.equal((await call(admin.createWeeklySchedule,{body:{post_code:'3977',suburb_town:'',mon:true}})).code,400);
 assert.equal((await call(admin.createWeeklySchedule,{body:{post_code:'3977',suburb_town:'Invalid flag',mon:'false'}})).code,400);
 assert.equal((await validation.validatePostCode('3977','2026-12-20')).isValid,true);
 assert.equal((await validation.validatePostCode('3977','2026-12-20','Cranbourne West')).isValid,false);
 assert.equal((await validation.validatePostCode('3977','2026-12-20',' new test suburb ')).isValid,true);
 assert.equal((await validation.validatePostCode('3977','2026-12-20','Unlisted suburb')).isValid,false);
 assert.equal((await validation.validatePostCode('3977','2026-02-30','Cranbourne West')).isValid,false);
 assert.equal((await validation.validatePostCode('3977','2026-12-21','Cranbourne West')).isValid,true);
 // Sunday, only new suburb available.
 let r=await call(lookup.checkDeliveryDate,{params:{postCode:'3977',date:'2026-12-20'}});assert.equal(r.code,200);assert.equal(r.data.validSuburbs.join(','),'New Test Suburb');
 await call(admin.updateWeeklySchedule,{params:{id:String(id)},body:{post_code:'3977',suburb_town:'Renamed Test Suburb',wed:true}});
 assert.equal((await validation.validatePostCode('3977','2026-12-20')).isValid,false);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM mealcart_postcode_suburbs WHERE mon=true')).rows[0].n,7);
 assert.equal((await call(admin.retiredWeeklyWrite,{params:{postCode:'3977'}})).code,409);
 await call(admin.deleteWeeklySchedule,{params:{id:String(id)}});await db.exec(migration);assert.equal((await call(admin.getWeeklySchedules)).data.data.length,7);
 const old=(await db.query("SELECT id FROM mealcart_postcode_suburbs WHERE suburb_town='Cranbourne'")).rows[0].id;await call(admin.deleteWeeklySchedule,{params:{id:String(old)}});await db.exec(migration);assert.equal((await call(admin.getWeeklySchedules)).data.data.length,6);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM meal_cart_delivery')).rows[0].n,7);
 let f=await call(admin.createFortnightlyPostcode,{body:{post_code:'3630',suburb_town:'Second regional suburb',is_active:true}});assert.equal(f.code,201);
 assert.equal((await call(lookup.getPostcodeSchedule,{params:{postCode:'3630'}})).data.suburbs.length,2);
 assert.equal((await validation.validatePostCode('3630','2099-01-07')).isValid,true);assert.equal((await validation.validatePostCode('3630','2099-01-07','Second regional suburb')).isValid,true);assert.equal((await validation.validatePostCode('3630','2099-01-08','Second regional suburb')).isValid,false);assert.equal((await validation.validatePostCode('3630','2099-01-21')).isValid,true);
 const search=await call(lookup.searchPostcodes,{query:{q:'3977',limit:20}});assert.equal(search.code,200);assert.equal(search.data.data.length,6);
 }finally{await db.close();}
});
