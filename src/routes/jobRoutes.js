// src/routes/jobRoutes.js
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const jobController = require('../controllers/jobController');
const collectionController = require('../controllers/collectionController');
const dbJobController = require('../controllers/dbJobController');
// All routes require authentication
router.use(authenticate);
router.get('/dashboard-analytics', require('../controllers/dashboardAnalyticsController').details);
router.get('/booking-route/:doNumber', require('../controllers/bookingRouteController').details);

const staffParcels = require('../controllers/staffParcelController');
router.get('/staff/parcel-customers', staffParcels.customers);
router.post('/staff/register-parcel', staffParcels.register);

// ===== DATABASE JOBS =====
router.get('/db-jobs', jobController.getJobs);
router.get('/db-jobs/:id', jobController.getJob);
router.delete('/db-jobs/:id', authorize('admin'), jobController.deleteJob);

// ===== CREATE JOBS =====
router.post('/shopify/bookings', (req,res,next)=>{req.bookingOrigin='shopify';next();}, jobController.createJob);
router.post('/create-job', jobController.createJob);
// Authenticated, non-writing review endpoints; never fall back to a save endpoint.
router.post('/review-delivery-manifest', upload.single('file'), require('../services/bulkBookingService').upload(false, true));
router.post('/review-collection-manifest', upload.single('file'), require('../services/bulkBookingService').upload(true, true));

router.post('/upload-manifest', upload.single('file'), jobController.uploadManifest);

// ===== COLLECTION UPLOAD =====
router.post('/upload-collection-manifest', upload.single('file'), collectionController.uploadCollectionManifest);

// ===== DETRACK API JOBS WITH FILTERS & PAGINATION =====
router.get('/detrack-jobs', jobController.getDetrackJobsWithFilters);

// ===== FETCH COLLECTIONS FROM DETRACK =====
router.get('/detrack-collections', jobController.getDetrackCollections);

// ===== DETRACK API JOBS =====
router.get('/jobs', jobController.getDetrackJobs);
router.get('/jobs/:id', jobController.getDetrackJob);
router.get('/job-by-barcode', jobController.getJobByBarcode);
router.get('/job-by-donumber', jobController.getJobByDoNumber);

const failureReports=require('../controllers/failureReportController');
router.get('/failure-report/:doNumber',failureReports.details);
router.get('/download-failure-report/:doNumber',failureReports.download);

// ===== DOWNLOAD / GENERATE POD =====
router.get('/download-pod/:doNumber', jobController.downloadPod);
router.get('/generate-pod/:doNumber', jobController.generatePod);

// ===== BOX SCANNING ROUTES =====
router.get('/box-status/:do_number', jobController.getBoxStatus);
router.post('/scan-box', jobController.scanBox);
router.post('/bulk-scan', jobController.bulkScan);

// ===== DASHBOARD =====
router.get('/dashboard-stats', jobController.getDashboardStats);

// ===== GROUPS =====
router.get('/groups', jobController.getGroups);
router.get('/groups/search-all', jobController.searchAllGroups);

// ===== 👇 NEW: CANCEL JOB =====
// Cancel a job (soft delete - updates status to 'cancelled')
router.put('/jobs/:doNumber/cancel', jobController.cancelJob);

// ===== 👇 NEW: UPDATE JOB =====
// Update a job (address, recipient, instructions, etc.)
router.put('/jobs/:doNumber', jobController.updateJob);
router.delete('/jobs/:doNumber', jobController.deleteJob);


router.get('/db-booking-media', dbJobController.getDbBookingMedia);
router.get('/db-booking-detail', dbJobController.getDbBookingDetail);
router.get('/db-jobs-list', dbJobController.getDbJobs);
router.get('/db-collections-list', dbJobController.getDbCollections);
module.exports = router;