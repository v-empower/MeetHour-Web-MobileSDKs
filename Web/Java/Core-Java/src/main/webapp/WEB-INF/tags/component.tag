<%@ tag pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ attribute name="x" required="true" type="java.util.Map" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fn" uri="jakarta.tags.functions" %>
<%@ taglib prefix="mh" tagdir="/WEB-INF/tags" %>
<c:choose>
  <c:when test="${x.type == 'alert'}">
    <div class="mh-alert mh-alert-${x.kind}" role="alert"><strong><c:out value="${x.title}"/></strong><c:out value="${x.text}"/>
      <c:if test="${not empty x.href}">&nbsp;<a href="<c:out value='${x.href}'/>"><c:out value="${x.linkLabel}"/></a></c:if></div>
  </c:when>
  <c:when test="${x.type == 'card'}">
    <section class="mh-card">
      <c:if test="${not empty x.title or not empty x.actions}">
        <div class="mh-card-header">
          <h2><c:out value="${x.title}"/></h2>
          <span class="mh-muted"><c:out value="${x.subtitle}"/></span>
          <c:if test="${not empty x.badge}"><span class="mh-badge mh-badge-${x.badgeKind}"><c:out value="${x.badge}"/></span></c:if>
          <c:forEach var="a" items="${x.actions}"><mh:action a="${a}"/></c:forEach>
        </div>
      </c:if>
      <c:forEach var="child" items="${x.children}"><mh:component x="${child}"/></c:forEach>
    </section>
  </c:when>
  <c:when test="${x.type == 'stats'}">
    <div class="mh-grid mh-grid-3 mh-mb">
      <c:forEach var="s" items="${x.items}"><div class="mh-card mh-stat"><span class="mh-stat-label"><c:out value="${s.label}"/></span><span class="mh-stat-value"><c:out value="${s.value}"/></span></div></c:forEach>
    </div>
  </c:when>
  <c:when test="${x.type == 'table'}">
    <c:choose>
      <c:when test="${empty x.rows}"><div class="mh-empty"><h3><c:out value="${x.emptyState.title}"/></h3><p><c:out value="${x.emptyState.text}"/></p></div></c:when>
      <c:otherwise>
        <div class="mh-table-wrap">
          <table class="mh-table">
            <thead><tr><c:if test="${not empty x.selectForm}"><th><span class="mh-sr-only">Select</span></th></c:if><c:forEach var="col" items="${x.columns}"><th><c:out value="${col}"/></th></c:forEach></tr></thead>
            <tbody>
              <c:forEach var="r" items="${x.rows}">
                <tr>
                  <c:if test="${not empty x.selectForm}"><td><input type="checkbox" name="${empty x.selectName ? 'contact_id' : x.selectName}" value="<c:out value='${r.select}'/>" form="<c:out value='${x.selectForm}'/>" aria-label="Select"></td></c:if>
                  <c:forEach var="cell" items="${r.cells}">
                    <td>
                      <c:choose>
                        <c:when test="${not empty cell.badge}"><span class="mh-badge<c:if test='${not empty cell.badgeKind}'> mh-badge-${cell.badgeKind}</c:if>"><c:out value="${cell.badge}"/></span></c:when>
                        <c:when test="${not empty cell.sub}"><strong><c:out value="${cell.text}"/></strong><br><span class="mh-muted${cell.subMono ? ' mh-mono' : ''}"><c:out value="${cell.sub}"/></span></c:when>
                        <c:when test="${cell.mono}"><span class="mh-mono"><c:out value="${cell.text}"/></span></c:when>
                        <c:otherwise><c:out value="${cell.text}"/></c:otherwise>
                      </c:choose>
                    </td>
                  </c:forEach>
                  <c:if test="${fn:length(x.columns) > fn:length(r.cells)}"><td class="mh-actions"><c:forEach var="a" items="${r.actions}"><mh:action a="${a}"/> </c:forEach></td></c:if>
                </tr>
              </c:forEach>
            </tbody>
          </table>
        </div>
        <c:if test="${not empty x.pagination}">
          <div class="mh-pagination"><span><c:out value="${x.pagination.text}"/></span><span class="mh-btn-group">
            <c:choose><c:when test="${empty x.pagination.prev}"><button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button></c:when><c:otherwise><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<c:out value='${x.pagination.prev}'/>">Previous</a></c:otherwise></c:choose>
            <c:choose><c:when test="${empty x.pagination.next}"><button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button></c:when><c:otherwise><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<c:out value='${x.pagination.next}'/>">Next</a></c:otherwise></c:choose>
          </span></div>
        </c:if>
      </c:otherwise>
    </c:choose>
  </c:when>
  <c:when test="${x.type == 'kv'}">
    <dl class="mh-kv">
      <c:forEach var="i" items="${x.items}">
        <dt><c:out value="${i.key}"/></dt>
        <dd${i.mono ? ' class="mh-mono"' : ''}><c:choose><c:when test="${not empty i.href}"><a href="<c:out value='${i.href}'/>" target="_blank" rel="noopener"><c:out value="${i.value}"/></a></c:when><c:otherwise><c:out value="${i.value}"/></c:otherwise></c:choose>
          <c:if test="${not empty i.copy}"> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<c:out value='${i.copy}'/>">Copy</button></c:if></dd>
      </c:forEach>
    </dl>
  </c:when>
  <c:when test="${x.type == 'group'}"><c:forEach var="child" items="${x.children}"><mh:component x="${child}"/></c:forEach></c:when>
  <c:when test="${x.type == 'code'}"><pre class="mh-code"><c:out value="${x.text}"/></pre></c:when>
  <c:when test="${x.type == 'text'}"><c:choose><c:when test="${x.heading}"><h3 class="mh-mt"><c:out value="${x.text}"/></h3></c:when><c:otherwise><p class="mh-muted mh-mt"><c:out value="${x.text}"/></p></c:otherwise></c:choose></c:when>
  <c:when test="${x.type == 'empty'}"><div class="mh-empty"><h3><c:out value="${x.title}"/></h3><p><c:out value="${x.text}"/></p></div></c:when>
  <c:when test="${x.type == 'buttons'}"><div class="mh-form-actions mh-mt"><c:forEach var="a" items="${x.items}"><mh:action a="${a}"/></c:forEach></div></c:when>
  <c:when test="${x.type == 'video'}"><video class="mh-mt" controls preload="metadata" src="<c:out value='${x.src}'/>" style="width:100%;border-radius:12px;background:#000"></video></c:when>
  <c:when test="${x.type == 'tabs'}">
    <div class="mh-tabs" role="tablist">
      <c:forEach var="t" items="${x.tabs}"><button type="button" role="tab" data-mh-tab="${t.id}" aria-selected="${t.selected}"><c:out value="${t.label}"/></button></c:forEach>
    </div>
    <c:forEach var="t" items="${x.tabs}"><div id="${t.id}" role="tabpanel"${t.selected ? '' : ' class="mh-hidden"'}><c:forEach var="child" items="${t.children}"><mh:component x="${child}"/></c:forEach></div></c:forEach>
  </c:when>
  <c:when test="${x.type == 'modal'}">
    <dialog class="mh-modal" id="<c:out value='${x.id}'/>" aria-labelledby="<c:out value='${x.id}'/>-title">
      <div class="mh-modal-body"><h2 id="<c:out value='${x.id}'/>-title"><c:out value="${x.title}"/></h2>
        <c:forEach var="child" items="${x.children}"><mh:component x="${child}"/></c:forEach></div>
      <div class="mh-modal-footer"><button type="button" class="mh-btn mh-btn-secondary" onclick="this.closest('dialog').close()">Close</button></div>
    </dialog>
    <c:if test="${x.open}"><script>document.getElementById('<c:out value="${x.id}"/>').showModal();</script></c:if>
  </c:when>
  <c:when test="${x.type == 'conference'}">
    <div class="mh-conference" id="mh-conference"
      data-domain="<c:out value='${x.domain}'/>" data-room="<c:out value='${x.room}'/>" data-jwt="<c:out value='${x.jwt}'/>"
      data-pcode="<c:out value='${x.pcode}'/>" data-api-key="<c:out value='${x.apiKey}'/>"></div>
    <script src="<c:out value='${x.script}'/>"></script>
    <script>
      (function () {
        var el = document.getElementById('mh-conference'), d = el.dataset;
        if (typeof MeetHourExternalAPI === 'undefined') { MH.toast('The conference script did not load. Check the API key.', 'danger'); return; }
        var options = { roomName: d.room, parentNode: el, apiKey: d.apiKey, pcode: d.pcode,
          interfaceConfigOverwrite: { applyMeetingSettings: true, disablePrejoinHeader: true, disablePrejoinFooter: true,
            SHOW_MEET_HOUR_WATERMARK: false, ENABLE_DESKTOP_DEEPLINK: false, HIDE_DEEP_LINKING_LOGO: true,
            MOBILE_APP_PROMO: false, ENABLE_MOBILE_BROWSER: true } };
        if (d.jwt) { options.jwt = d.jwt; }
        window.meetHourApi = new MeetHourExternalAPI(d.domain, options);
      })();
    </script>
  </c:when>
  <c:when test="${x.type == 'meetings'}">
    <c:choose>
      <c:when test="${empty x.rows}"><div class="mh-empty"><h3><c:out value="${x.emptyState.title}"/></h3><p><c:out value="${x.emptyState.text}"/></p></div></c:when>
      <c:otherwise>
        <c:if test="${not empty x.note}"><div class="mh-list-toolbar"><span class="mh-muted" style="font-size:.8125rem"><c:out value="${x.note}"/></span></div></c:if>
        <div class="mh-meetings">
          <div class="mh-meeting-head"><span>When</span><span>Meeting</span><span>Your role</span><span>Actions</span></div>
          <c:forEach var="r" items="${x.rows}">
            <div class="mh-meeting-row">
              <div class="mh-when"><span class="mh-when-day"><c:out value="${r.day}"/></span><span class="mh-when-time"><c:out value="${r.time}"/></span></div>
              <div class="mh-meeting-main">
                <span class="mh-meeting-initials" aria-hidden="true"><c:out value="${r.initials}"/></span>
                <div class="mh-meeting-text">
                  <a class="mh-meeting-title" href="<c:out value='${r.href}'/>"><c:out value="${r.title}"/></a>
                  <span class="mh-meeting-meta"><span class="mh-mono"><c:out value="${r.meetingId}"/></span><button type="button" class="mh-link-btn" data-mh-copy="<c:out value='${r.meetingId}'/>" aria-label="Copy meeting ID">Copy</button><c:if test="${r.recurring}"><span class="mh-badge">Recurring</span></c:if></span>
                </div>
              </div>
              <div class="mh-meeting-role"><c:choose><c:when test="${r.organizer}"><span class="mh-badge mh-badge-success">Organizer</span></c:when><c:otherwise><span class="mh-badge mh-badge-violet">Invited</span></c:otherwise></c:choose></div>
              <div class="mh-meeting-actions"><c:forEach var="a" items="${r.actions}"><mh:action a="${a}"/></c:forEach></div>
            </div>
          </c:forEach>
        </div>
        <c:if test="${not empty x.pagination}">
          <div class="mh-pagination"><span><c:out value="${x.pagination.text}"/></span><span class="mh-btn-group">
            <c:choose><c:when test="${empty x.pagination.prev}"><button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button></c:when><c:otherwise><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<c:out value='${x.pagination.prev}'/>">Previous</a></c:otherwise></c:choose>
            <c:choose><c:when test="${empty x.pagination.next}"><button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button></c:when><c:otherwise><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<c:out value='${x.pagination.next}'/>">Next</a></c:otherwise></c:choose>
          </span></div>
        </c:if>
      </c:otherwise>
    </c:choose>
  </c:when>
  <c:when test="${x.type == 'nextMeeting'}">
    <section class="mh-next-meeting" aria-label="Next meeting">
      <div>
        <div class="mh-next-meeting-label"><c:out value="${x.label}"/></div>
        <div class="mh-next-meeting-title"><c:out value="${x.title}"/></div>
        <div class="mh-next-meeting-meta"><c:out value="${x.meta}"/></div>
      </div>
      <div class="mh-btn-group"><c:forEach var="a" items="${x.actions}"><mh:action a="${a}"/></c:forEach></div>
    </section>
  </c:when>
  <c:when test="${x.type == 'quickActions'}">
    <div class="mh-quick-actions"><c:forEach var="q" items="${x.items}"><a class="mh-quick" href="<c:out value='${q.href}'/>"><span class="mh-icon-chip mh-icon-chip-sm mh-icon-chip-${q.tone}"><i class="mh-ico mh-ico-${q.icon}" aria-hidden="true"></i></span><span><c:out value="${q.label}"/><small><c:out value="${q.sub}"/></small></span></a></c:forEach></div>
  </c:when>
  <c:when test="${x.type == 'summary'}">
    <div class="mh-meeting-summary">
      <span class="mh-eyebrow"><c:out value="${x.eyebrow}"/></span>
      <strong><c:out value="${x.title}"/></strong>
      <span class="mh-muted"><c:out value="${x.meta}"/></span>
      <c:if test="${not empty x.href}"><a href="<c:out value='${x.href}'/>"><c:out value="${x.linkLabel}"/></a></c:if>
    </div>
  </c:when>
  <c:when test="${x.type == 'joinLayout'}">
    <div class="mh-join-layout">
      <div class="mh-card mh-join-side"><c:forEach var="child" items="${x.side}"><mh:component x="${child}"/></c:forEach></div>
      <section class="mh-stage" aria-label="Conference">
        <c:choose>
          <c:when test="${not empty x.stage}"><c:forEach var="child" items="${x.stage}"><mh:component x="${child}"/></c:forEach></c:when>
          <c:otherwise>
            <div class="mh-stage-empty">
              <span class="mh-stage-icon"><i class="mh-ico mh-ico-join" aria-hidden="true"></i></span>
              <strong><c:out value="${empty x.emptyTitle ? 'Your meeting opens here' : x.emptyTitle}"/></strong>
              <p><c:out value="${empty x.emptyText ? 'Pick who you join as, then Join. The conference loads in this panel.' : x.emptyText}"/></p>
              <span class="mh-stage-note">Embedded with the Meet Hour web SDK</span>
            </div>
          </c:otherwise>
        </c:choose>
      </section>
    </div>
  </c:when>
  <c:when test="${x.type == 'form'}">
    <form class="mh-form${x.inline ? ' mh-row' : ''}${not empty x.cls ? ' '.concat(x.cls) : ''}" method="${x.method}" action="<c:out value='${x.action}'/>"${x.multipart ? ' enctype="multipart/form-data"' : ''}<c:if test="${not empty x.id}"> id="<c:out value='${x.id}'/>"</c:if><c:if test="${not empty x.confirm}"> data-mh-confirm="<c:out value='${x.confirm}'/>"</c:if>${x.inline ? ' style="align-items:flex-end"' : ''}>
      <c:forEach var="i" items="${x.items}"><mh:field f="${i}"/></c:forEach>
      <c:if test="${not empty x.hint}"><p class="mh-hint"><c:out value="${x.hint}"/></p></c:if>
      <div class="mh-form-actions">
        <c:if test="${not empty x.cancel}"><a class="mh-btn mh-btn-secondary" href="<c:out value='${x.cancel}'/>">Cancel</a></c:if>
        <button type="submit" class="mh-btn${x.danger ? ' mh-btn-danger' : ''}${not empty x.submitCls ? ' '.concat(x.submitCls) : ''}"><c:out value="${x.submit}"/></button>
      </div>
    </form>
  </c:when>
</c:choose>
