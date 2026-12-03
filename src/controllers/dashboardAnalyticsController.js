const {pool,handler}=require('../services/databaseBookingService');
const {dashboardAnalytics}=require('../services/dashboardAnalyticsService');
exports.details=handler(async(req,res)=>{const client=await pool.connect();try{await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const data=await dashboardAnalytics(req,client);await client.query('COMMIT');res.set('Cache-Control','no-store');return res.json({success:true,data});}catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}});
