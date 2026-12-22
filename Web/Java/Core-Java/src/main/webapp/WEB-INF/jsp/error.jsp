<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" isErrorPage="true" trimDirectiveWhitespaces="true" %>
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Error · Meet Hour example</title>
  <link rel="stylesheet" href="${pageContext.request.contextPath}/assets/meethour-ui.css">
</head>
<body>
<main class="mh-content">
  <div class="mh-page-header"><div><h1>Something went wrong</h1><p>HTTP ${requestScope['jakarta.servlet.error.status_code']}. The server log has the details.</p></div></div>
  <div class="mh-alert mh-alert-danger" role="alert"><strong>The page could not be shown</strong><a href="${pageContext.request.contextPath}/">Go home</a></div>
</main>
</body>
</html>
