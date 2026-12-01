import type {MonitoringMetrics,MonitoringSnapshot} from '../../api/platformMonitoring';
type Reading=MonitoringMetrics|MonitoringSnapshot|undefined;
export function shouldRecover(reading:Reading):boolean{
 if(!reading||(reading.state!=='unavailable'&&reading.state!=='partial'))return false;
 return !reading.reason||['upstream_unavailable','upstream_rate_limited','connection_failed'].includes(reading.reason);
}
export function recoveryDelay(attempt:number):number{
 return Math.min(120000,30000*2**Math.max(0,Math.min(2,attempt)));
}
export function monitoringFailureLabel(reading:Reading):string{
 switch(reading?.reason){
  case 'authentication_failed':return 'Grafana rejected the read token. Check whether it expired or was revoked.';
  case 'permission_denied':return 'Grafana denied access. Check the service account and data source permissions.';
  case 'datasource_not_found':return 'Grafana could not find the configured data source. Verify its UID.';
  case 'upstream_rate_limited':return 'Grafana is rate limiting monitoring queries.';
  case 'upstream_unavailable':return 'Grafana is temporarily unavailable or starting up.';
  case 'connection_failed':return 'The backend could not connect to Grafana or complete the request.';
  case 'invalid_response':return 'Grafana returned an unexpected monitoring response. Check the data source and queries.';
  default:return 'The monitoring source did not return usable data.';
 }
}
