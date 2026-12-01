// Used by layouts/moved.njk: send the visitor to the page that replaced this one, keeping ?route=, ?coating= and #hash.
(function () {
  var to = document.documentElement.getAttribute("data-moved-to");
  if (to) location.replace(to + location.search + location.hash);
})();
