exports.assertManifestDateAllowed=(date,now=new Date())=>{
 const invalid=message=>Object.assign(new Error(message),{status:400});
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(new Date(date).getTime())||new Date(date).toISOString().slice(0,10)!==date)throw invalid('Select a valid scheduled date.');
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 const today=`${parts.year}-${parts.month}-${parts.day}`,next=new Date(today+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);const tomorrow=next.toISOString().slice(0,10);
 if(date<today)throw invalid('Past dates cannot be booked.');
 if(date===tomorrow&&(Number(parts.hour)>16||(Number(parts.hour)===16&&Number(parts.minute)>0)))throw invalid('Tomorrow is unavailable after the 4 PM cutoff. Select a later date.');
};
