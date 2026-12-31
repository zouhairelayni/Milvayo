// /scripts/c10-overlay.cjs
'use strict';
const {createHash}=require('node:crypto');
function overlay(source,{uids,projects,expires},now=Date.now()){
 if(createHash('sha256').update(source).digest('hex')!=='3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6')throw Error('Unreviewed Rules source');
 for(const ids of [uids,projects]){
  if(!Array.isArray(ids)||ids.length!==2||new Set(ids).size!==2||!Array.from(ids).every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(id)))throw Error('Expected two distinct bounded identifiers');
 }
 const end=Date.parse(expires);
 if(!Number.isSafeInteger(now)||!Number.isFinite(end)||new Date(end).toISOString()!==expires||end<=now||end-now>86400000)throw Error('Invalid UTC test window');
 const start=source.indexOf('match /sparkProjects/{pid} {'),stop=source.indexOf('match /{path=**}',start);
 let count=0;
 const block=source.slice(start,stop).replace(/(allow [^:]+: if )([^;]+);/g,(line,prefix,body)=>{
  if(body==='false')return line;
  count++;
  return prefix+'hostedPilotAllowed(pid) && ('+body+');';
 });
 if(start<0||stop<0||count!==50)throw Error('Unexpected permission inventory');
 return source.slice(0,start)+`function hostedPilotAllowed(pid) {
      return request.auth != null && request.auth.token.email_verified == true &&
        request.auth.uid in ${JSON.stringify(uids)} && pid in ${JSON.stringify(projects)} &&
        request.time < timestamp.value(${end});
    }
    `+block+source.slice(stop);
}
module.exports={overlay};
