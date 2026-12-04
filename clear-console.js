// clear-console.js
var CLEAR_CONSOLE = 0;
// 0 - vypisovanie
// 1 - mazanie
(function() {
    if (CLEAR_CONSOLE === 1) {
        var originalLog = console.log;
        var originalInfo = console.info;
        var originalWarn = console.warn;
        var originalError = console.error;
        var originalDebug = console.debug;        
        console.log = function() {};
        console.info = function() {};
        console.warn = function() {};
        console.error = function() {};
        console.debug = function() {};        
        if (console.groupCollapsed) console.groupCollapsed = function() {};
        if (console.group) console.group = function() {};
        if (console.groupEnd) console.groupEnd = function() {};
        if (console.table) console.table = function() {};
        if (console.dir) console.dir = function() {};
        if (console.time) console.time = function() {};
        if (console.timeEnd) console.timeEnd = function() {};
        if (console.trace) console.trace = function() {};
        if (console.assert) console.assert = function() {};        
        var clearIntervalId = setInterval(function() {
            if (typeof console !== 'undefined' && typeof console.clear === 'function') {
                console.clear();
            }
        }, 10);        
        setTimeout(function() {
            clearInterval(clearIntervalId);
        }, 3000);
    }
})();
