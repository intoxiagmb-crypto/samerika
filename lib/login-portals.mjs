// Shared names only. The server always authorizes against the stored account role.
export function isLoginPortal(portal) {
  return ['company', 'staff', 'agent', 'customer'].includes(portal);
}
export function portalForRole(role) {
  return role === 'ADMIN' ? 'company' : role === 'PARTNER' ? 'agent' : role === 'CUSTOMER' ? 'customer' :
    ['SALES', 'MANAGER', 'TECHNICAL', 'VERIFIER', 'FINANCE'].includes(role) ? 'staff' : null;
}
export function portalForLoginPath(path) {
  return ({ '/login/company': 'company', '/login/staff': 'staff', '/login/partner': 'agent', '/login/agent': 'agent', '/login/customer': 'customer' })[path] || null;
}
