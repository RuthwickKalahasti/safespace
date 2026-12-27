'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {defineSecret}=require('firebase-functions/params');
const {submit,PublicError}=require('./policy.cjs');
initializeApp();
const secret=defineSecret('RATE_LIMIT_SECRET');
exports.publicSubmit=onCall({region:'asia-south1',enforceAppCheck:true,secrets:[secret],minInstances:0,maxInstances:2,concurrency:8,timeoutSeconds:30,memory:'256MiB'},async request=>{
  try{return await submit(getFirestore(),request.data,{now:Date.now(),ip:request.rawRequest.ip,appVerified:!!request.app,secret:secret.value()});}
  catch(e){if(e instanceof PublicError)throw new HttpsError(e.code,e.message);if(e.code===6)throw new HttpsError('already-exists','This submission already exists.');throw new HttpsError('internal','Could not complete your submission. Please try again.');}
});
