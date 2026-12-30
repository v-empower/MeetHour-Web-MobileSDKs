<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="mh" tagdir="/WEB-INF/tags" %>
<c:set var="p" value="${requestScope.page}"/>
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><c:out value="${p.title}"/> · Meet Hour example</title>
  <link rel="stylesheet" href="${pageContext.request.contextPath}/assets/meethour-ui.css">
  <script src="${pageContext.request.contextPath}/assets/meethour-ui.js" defer></script>
</head>
<body>
<div class="mh-app">
  <aside class="mh-sidebar" aria-label="Main navigation">
    <div class="mh-brand">
      <span class="mh-logo" role="img" aria-label="Meet Hour"></span>
      <small>SDK example · <c:out value="${p.stack}"/></small>
    </div>
    <nav class="mh-nav">
      <div class="mh-nav-section">Start</div>
      <mh:nav key="home" href="./" label="Home" current="${p.nav}"/>
      <mh:nav key="settings" href="settings" label="Settings" current="${p.nav}"/>
      <div class="mh-nav-section">Meetings</div>
      <mh:nav key="meetings" href="meetings" label="Meetings" current="${p.nav}"/>
      <mh:nav key="schedule" href="schedule" label="Schedule" current="${p.nav}"/>
      <mh:nav key="join" href="join" label="Join" current="${p.nav}"/>
      <div class="mh-nav-section">People</div>
      <mh:nav key="contacts" href="contacts" label="Contacts" current="${p.nav}"/>
      <mh:nav key="hosts" href="hosts" label="Hosts" current="${p.nav}"/>
      <div class="mh-nav-section">Content</div>
      <mh:nav key="recordings" href="recordings" label="Recordings" current="${p.nav}"/>
      <mh:nav key="transcriptions" href="transcriptions" label="Transcriptions" current="${p.nav}"/>
      <div class="mh-nav-section">Insights</div>
      <mh:nav key="analytics" href="analytics" label="Analytics" current="${p.nav}"/>
      <div class="mh-nav-section">Webinars</div>
      <mh:nav key="webinars" href="webinars" label="Webinars" current="${p.nav}"/>
      <div class="mh-nav-section">Account</div>
      <mh:nav key="subscription" href="subscription" label="Subscription" current="${p.nav}"/>
      <mh:nav key="notifications" href="notifications" label="Notifications" current="${p.nav}"/>
      <div class="mh-nav-section">Developer</div>
      <mh:nav key="webhooks" href="webhooks" label="Webhooks" current="${p.nav}"/>
      <mh:nav key="explorer" href="explorer" label="API Explorer" current="${p.nav}"/>
    </nav>
  </aside>

  <div class="mh-main">
    <header class="mh-topbar">
      <div class="mh-row">
        <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu"><i class="mh-ico mh-ico-menu" aria-hidden="true"></i></button>
        <ol class="mh-breadcrumb" aria-label="Breadcrumb">
          <li><a href="./">Meet Hour</a></li>
          <c:if test="${p.crumbParent}"><li><a href="meetings">Meetings</a></li></c:if>
          <li aria-current="page"><c:out value="${p.crumb}"/></li>
        </ol>
      </div>
      <div class="mh-topbar-actions">
        <c:choose>
          <c:when test="${p.connected}"><span class="mh-badge mh-badge-success">Connected · <c:out value="${p.connectedAs}"/></span></c:when>
          <c:otherwise><a class="mh-badge mh-badge-muted" href="settings">Not connected</a></c:otherwise>
        </c:choose>
        <button type="button" class="mh-icon-btn" data-mh-theme-toggle aria-label="Theme"></button>
      </div>
    </header>

    <main class="mh-content">
      <div class="mh-page-header">
        <div class="mh-page-title">
          <span class="mh-icon-chip"><i class="mh-ico mh-ico-${p.nav}" aria-hidden="true"></i></span>
          <div><h1><c:out value="${p.title}"/></h1><p><c:out value="${p.subtitle}"/></p></div>
        </div>
        <c:if test="${not empty p.headerActions}">
          <div class="mh-btn-group"><c:forEach var="a" items="${p.headerActions}"><mh:action a="${a}"/></c:forEach></div>
        </c:if>
      </div>

      <c:forEach var="a" items="${p.alerts}"><mh:component x="${a}"/></c:forEach>
      <c:forEach var="comp" items="${p.components}"><mh:component x="${comp}"/></c:forEach>

      <details class="mh-card">
        <summary><strong>API calls on this page</strong></summary>
        <c:choose>
          <c:when test="${empty p.calls}"><p class="mh-muted mh-mt">This page made no SDK calls.</p></c:when>
          <c:otherwise>
            <c:forEach var="call" items="${p.calls}">
              <p class="mh-muted mh-mt"><code><c:out value="${call.method}"/></code>
                <c:if test="${not call.ok}"> <span class="mh-badge mh-badge-danger">failed</span></c:if></p>
              <pre class="mh-code"><c:out value="Request:
${call.request}

Response:
${call.response}"/></pre>
            </c:forEach>
          </c:otherwise>
        </c:choose>
      </details>
    </main>
  </div>
</div>
</body>
</html>
