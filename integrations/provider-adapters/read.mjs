import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {jiraXray} from './jira-xray.mjs';
import {azureDevOps} from './azure.mjs';
const [provider,configFile,protectedFile,coreDir]=process.argv.slice(2);
const parse=file=>{
  const st=fs.statSync(file);
  if(!st.isFile()||st.size>2000000)throw Error('Use a regular JSON file smaller than 2 MB');
  return JSON.parse(fs.readFileSync(file,'utf8'));
};
try {
  const cfg=parse(configFile), proof=protectedFile?parse(protectedFile):undefined;
  let result;
  if(provider==='jira-xray') result=await jiraXray(cfg,proof,{jira:process.env.AV2_JIRA_BASIC,xray:process.env.AV2_XRAY_TOKEN});
  else if(provider==='azure') {
    const core=(await import(pathToFileURL(resolve(coreDir,'framework/azure-native-evidence.mjs')))).collectAzureNativeEvidence;
    result=await azureDevOps(cfg,proof,{azure:process.env.AV2_AZURE_BEARER},core);
  } else throw Error('Expected jira-xray or azure');
  console.log(JSON.stringify(result,null,2));
} catch { console.error('Cannot produce advisory input. Check provider, paths and local configuration.'); process.exitCode=1; }
