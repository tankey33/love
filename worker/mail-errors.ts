export function safeMailError(e:unknown){
 const msg=e instanceof Error?e.message:'';
 if(/^(smtp (?:code \d{3}|timeout|connection failed|protocol error|not configured|TLS required|auth unsupported|disconnected|invalid address|invalid host|invalid security or port)|email not configured|mock failure)$/.test(msg))return msg;
 return 'delivery error';
}
export function mailErrorMessage(error:string){
 if(error==='email not configured'||error==='smtp not configured')return '邮件发送尚未配置，请保存 SMTP 授权码';
 if(error==='smtp code 535'||error==='smtp code 534')return 'SMTP 认证失败，请确认邮箱账号、客户端授权码及 SMTP 服务已开启';
 if(/^smtp code \d{3}$/.test(error))return '邮件服务器拒绝请求（'+error.slice(10)+'），请检查发件邮箱、授权码及邮箱设置';
 if(error.startsWith('smtp '))return 'SMTP 连接或加密发送失败（'+error+'），请检查 SMTP 主机、端口和 TLS 设置';
 return '邮件发送失败，请检查发送设置（'+error+'）';
}
