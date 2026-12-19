import {createHash} from 'node:crypto';
import {AwsClient} from 'aws4fetch';
export async function signedR2Client(){
  const token=process.env.CLOUDFLARE_API_TOKEN;if(!token)throw Error('Cloudflare token is not configured.');
  const response=await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000)});
  const verified=await response.json();if(!response.ok||!verified.success||verified.result?.status!=='active'||!verified.result?.id)throw Error('Cloudflare token verification failed.');
  const client=new AwsClient({accessKeyId:verified.result.id,secretAccessKey:createHash('sha256').update(token).digest('hex'),service:'s3',region:'auto',retries:5});
  const account=process.env.CLOUDFLARE_ACCOUNT_ID||'f400e5cfc5e8cd621a3c3f9264a92bc4';
  return {client,base:`https://${account}.r2.cloudflarestorage.com/to-dream-is-to-drift/`};
}
