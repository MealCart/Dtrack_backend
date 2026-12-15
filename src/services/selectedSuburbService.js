const availability = require('./postCodeValidationService');
exports.assertSelectedSuburb = async (body, postcodeField, dateField) => {
 if(body.validate_suburb !== true && body.suburb === undefined)return; // legacy bulk/Shopify contract
 if(typeof body.suburb!=='string'||!body.suburb.trim())throw Object.assign(new Error('Select a suburb for this postcode.'),{status:400});
 const result=await availability.validatePostCode(body[postcodeField],body[dateField],body.suburb);
 if(!result.isValid)throw Object.assign(new Error(result.message||'This suburb is not available on the selected date.'),{status:400,code:'SUBURB_UNAVAILABLE'});
 // Persist the selected dropdown value in the fields already used by the two booking forms.
 if(postcodeField==='postal_code')body.address_2=body.suburb.trim();else body.city=body.suburb.trim();
};
