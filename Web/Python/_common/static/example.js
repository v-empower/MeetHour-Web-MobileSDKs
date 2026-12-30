/*
 * Small helpers for the Python examples, on top of meethour-ui.js:
 *   <button data-mh-open="dialog-id" data-fill-name="value" ...>  opens <dialog id="dialog-id"> and sets the
 *                                                                 value of each [name=...] field inside it
 *   <button data-mh-close>                                        closes the dialog it is in
 */
(function () {
  'use strict';
  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-mh-open]');
    if (opener) {
      var dialog = document.getElementById(opener.getAttribute('data-mh-open'));
      if (!dialog) return;
      Array.prototype.forEach.call(opener.attributes, function (attr) {
        if (attr.name.indexOf('data-fill-') !== 0) return;
        var field = dialog.querySelector('[name="' + attr.name.slice(10).replace(/-/g, '_') + '"]');
        if (field) field.value = attr.value;
      });
      if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
      return;
    }
    var closer = e.target.closest('[data-mh-close]');
    if (closer) {
      var d = closer.closest('dialog');
      if (d) d.close();
    }
  });
})();
