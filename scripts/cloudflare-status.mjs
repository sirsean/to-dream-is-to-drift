const token=process.env.CLOUDFLARE_API_TOKEN;
if(!token){console.log('Cloudflare API token: not configured');process.exit(2);}
async function api(path){const response=await fetch('https://api.cloudflare.com/client/v4'+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});const body=await response.json();if(!body.success)throw Error('Cloudflare API request failed: '+response.status+' '+body.errors?.map(e=>e.code).join(','));return body.result;}
try {
  const [accounts,zones]=await Promise.all([api('/accounts'),api('/zones?name=sirsean.me')]);
  console.log(JSON.stringify({accounts:accounts.map(a=>({id:a.id,name:a.name})),zones:zones.map(z=>({id:z.id,name:z.name,status:z.status,accountId:z.account.id}))},null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
