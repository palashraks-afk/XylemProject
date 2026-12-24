import {solveScopes,hash,MODEL} from './domain.mjs';
self.onmessage=async(e)=>{
  const {id,inputs}=e.data;
  try {
    const result=solveScopes(inputs.candidates,inputs.budget);
    const receipt={model:MODEL,inputs,result,scenarioHash:await hash(inputs),resultHash:await hash(result)};
    self.postMessage({id,receipt});
  } catch(err){self.postMessage({id,error:String(err.message||err)});}
};
