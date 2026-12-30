// Only expose known provider categories. Never retain raw provider error messages
// (which may contain addresses, request data or secrets).
export function resendFailure(status:number,value:unknown){
 const payload=value&&typeof value==='object'?value as Record<string,unknown>:{};
 const name=typeof payload.name==='string'?payload.name:'',msg=typeof payload.message==='string'?payload.message.toLowerCase():'';
 let code='request_rejected';
 if(/not verified|unverified|verify your domain/.test(msg)||name==='domain_not_verified')code='domain_not_verified';
 else if(/testing email|testing domain|only send testing|resend\.dev/.test(msg)||name==='testing_domain_restriction')code='testing_domain_restriction';
 else if(name==='restricted_api_key'||/not permitted|not authorized.*domain|restricted.*key/.test(msg))code='restricted_api_key';
 else if(name==='invalid_api_key'||name==='missing_api_key'||status===401)code='invalid_api_key';
 else if(name==='daily_quota_exceeded'||name==='monthly_quota_exceeded')code='quota_exceeded';
 else if(status===429||name==='rate_limit_exceeded')code='rate_limit_exceeded';
 else if(name==='invalid_from_address'||/invalid.*from address|from.*must be/.test(msg))code='invalid_from_address';
 else if(name==='invalid_to_address')code='invalid_to_address';
 else if(status>=500)code='provider_unavailable';
 else if(name==='validation_error'||status===400||status===422)code='validation_error';
 else if(status===403)code='permission_denied';
 return 'resend HTTP '+status+' '+code;
}
export function safeMailError(e:unknown){
 const msg=e instanceof Error?e.message:'';
 if(/^(resend HTTP \d{3} (?:domain_not_verified|testing_domain_restriction|restricted_api_key|invalid_api_key|quota_exceeded|rate_limit_exceeded|invalid_from_address|invalid_to_address|provider_unavailable|validation_error|permission_denied|request_rejected)|resend connection failed|mail HTTP \d{3}|smtp (?:code \d{3}|timeout|connection failed|protocol error|not configured|TLS required|auth unsupported|disconnected|invalid address|invalid host|invalid security or port)|email not configured|mock failure)$/.test(msg))return msg;
 return 'delivery error';
}
export function mailErrorMessage(error:string){
 const match=/^resend HTTP (\d{3}) (\w+)$/.exec(error);
 if(match){
  const explanations:Record<string,string>={
   domain_not_verified:'发件域名未验证，请在 Resend Domains 确认 itestv.com 为 Verified，或验证对应发件域名',
   testing_domain_restriction:'Resend 测试域名限制，请使用自己的已验证发件域名',
   restricted_api_key:'API Key 没有此发件域名的发送权限，请检查 Sending access 与绑定域名',
   invalid_api_key:'API Key 无效或已撤销，请在 Cloudflare 更新 RESEND_API_KEY 密钥',
   quota_exceeded:'Resend 额度已用尽，请查看账户配额',
   rate_limit_exceeded:'发送频率超限，请稍后重试',
   invalid_from_address:'发件地址格式或发件域名不正确，请检查邮箱设置',
   invalid_to_address:'收件邮箱格式不正确，请检查管理员的通知邮箱',
   provider_unavailable:'Resend 服务暂不可用，请稍后重试',
   validation_error:'邮件参数验证失败，请检查发件地址、收件地址与邮件设置',
   permission_denied:'Resend 拒绝访问，请检查密钥权限与域名验证状态',
   request_rejected:'Resend 拒绝了请求，请查看 Resend Logs 中的相同状态码',
  };
  return 'Resend 发送失败（HTTP '+match[1]+' / '+match[2]+'）：'+(explanations[match[2]]??'请检查发送配置');
 }
 if(error==='resend connection failed')return '未能连接 Resend API（网络或超时），请稍后重试；本次请求可能未到达 Resend 日志';
 if(error==='email not configured'||error==='smtp not configured')return '邮件发送尚未配置，请保存 SMTP 授权码或添加 Resend 密钥';
 if(error==='smtp code 535'||error==='smtp code 534')return 'SMTP 认证失败，请确认邮箱账号、客户端授权码及 SMTP 服务已开启';
 if(/^smtp code \d{3}$/.test(error))return '邮件服务器拒绝请求（'+error.slice(10)+'），请检查发件邮箱、授权码及邮箱设置';
 if(error.startsWith('smtp '))return 'SMTP 连接或加密发送失败（'+error+'），请检查 SMTP 主机、端口和 TLS 设置';
 return '邮件发送失败，请检查发送设置（'+error+'）';
}
