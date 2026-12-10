// Runs core chrome, then every section registered with KW.add(), then reveals.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => KW.boot());
else KW.boot();
