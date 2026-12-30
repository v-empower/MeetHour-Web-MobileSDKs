<%@ tag pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ attribute name="f" required="true" type="java.util.Map" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="mh" tagdir="/WEB-INF/tags" %>
<c:choose>
  <c:when test="${f.kind == 'row'}"><div class="mh-form-row"><c:forEach var="i" items="${f.items}"><mh:field f="${i}"/></c:forEach></div></c:when>
  <c:when test="${f.kind == 'fieldset'}">
    <fieldset class="mh-fieldset"><legend><c:out value="${f.legend}"/></legend>
      <c:forEach var="i" items="${f.items}"><mh:field f="${i}"/></c:forEach>
      <c:if test="${not empty f.hint}"><p class="mh-hint mh-mt"><c:out value="${f.hint}"/></p></c:if>
    </fieldset>
  </c:when>
  <c:when test="${f.kind == 'section'}">
    <fieldset class="mh-section"><legend class="mh-section-title"><span class="mh-step">${f.step}</span><c:out value="${f.legend}"/></legend>
      <c:forEach var="i" items="${f.items}"><mh:field f="${i}"/></c:forEach>
      <c:if test="${not empty f.hint}"><p class="mh-hint"><c:out value="${f.hint}"/></p></c:if>
    </fieldset>
  </c:when>
  <c:when test="${f.kind == 'tools'}">
    <div class="mh-tools"><c:forEach var="t" items="${f.items}"><label class="mh-tool"><span class="mh-tool-mark<c:if test="${not empty t.tone}"> mh-tool-mark-${t.tone}</c:if>"><c:out value="${t.mark}"/></span><span><c:out value="${t.label}"/></span><input type="checkbox" name="<c:out value='${t.name}'/>" value="<c:out value='${t.value}'/>"${t.checked ? ' checked' : ''}></label></c:forEach></div>
  </c:when>
  <c:when test="${f.kind == 'people'}">
    <h2><c:out value="${f.label}"/></h2>
    <div class="mh-people" role="radiogroup" aria-label="<c:out value='${f.label}'/>"><c:forEach var="o" items="${f.items}"><label class="mh-person"><input type="radio" name="<c:out value='${o.name}'/>" value="<c:out value='${o.value}'/>"${o.checked ? ' checked' : ''}><span class="mh-avatar<c:if test="${not empty o.tone}"> mh-avatar-${o.tone}</c:if>" aria-hidden="true"><c:out value="${o.initials}"/></span><span class="mh-person-text"><span class="mh-person-name"><c:out value="${o.title}"/></span><span class="mh-person-role"><c:out value="${o.role}"/></span></span></label></c:forEach></div>
  </c:when>
  <c:when test="${f.kind == 'checks'}">
    <c:if test="${not empty f.label}"><p class="mh-muted mh-mt"><c:out value="${f.label}"/></p></c:if>
    <div class="mh-checks"><c:forEach var="i" items="${f.items}"><mh:field f="${i}"/></c:forEach></div>
  </c:when>
  <c:when test="${f.type == 'hidden'}"><input type="hidden" name="<c:out value='${f.name}'/>" value="<c:out value='${f.value}'/>"></c:when>
  <c:when test="${f.type == 'checkbox'}"><label class="mh-check"><input type="checkbox" name="<c:out value='${f.name}'/>" value="<c:out value='${f.value}'/>"${f.checked ? ' checked' : ''}${f['switch'] ? ' role="switch"' : ''}> <c:out value="${f.label}"/></label></c:when>
  <c:otherwise>
    <div class="mh-field">
      <label for="<c:out value='${f.id}'/>"><c:out value="${f.label}"/></label>
      <c:choose>
        <c:when test="${f.type == 'select'}">
          <select class="mh-select" id="<c:out value='${f.id}'/>" name="<c:out value='${f.name}'/>"${f.required ? ' required' : ''}${f.autosubmit ? ' onchange="this.form.submit()"' : ''}>
            <c:forEach var="o" items="${f.options}"><option value="<c:out value='${o.value}'/>"${o.selected ? ' selected' : ''}><c:out value="${o.label}"/></option></c:forEach>
            <c:forEach var="g" items="${f.groups}"><optgroup label="<c:out value='${g.label}'/>"><c:forEach var="o" items="${g.options}"><option value="<c:out value='${o.value}'/>"${o.selected ? ' selected' : ''}><c:out value="${o.label}"/></option></c:forEach></optgroup></c:forEach>
          </select>
        </c:when>
        <c:when test="${f.type == 'textarea'}"><textarea class="mh-textarea${f.mono ? ' mh-mono' : ''}" id="<c:out value='${f.id}'/>" name="<c:out value='${f.name}'/>" rows="${empty f.rows ? 3 : f.rows}"${f.required ? ' required' : ''}<c:if test="${not empty f.placeholder}"> placeholder="<c:out value='${f.placeholder}'/>"</c:if>${not empty f.error ? ' aria-invalid="true"' : ''}><c:out value="${f.value}"/></textarea></c:when>
        <c:otherwise><input class="mh-input" type="${f.type}" id="<c:out value='${f.id}'/>" name="<c:out value='${f.name}'/>"<c:if test="${f.type != 'file' && f.type != 'password'}"> value="<c:out value='${f.value}'/>"</c:if>${f.required ? ' required' : ''}<c:if test="${not empty f.placeholder}"> placeholder="<c:out value='${f.placeholder}'/>"</c:if><c:if test="${not empty f.min}"> min="${f.min}"</c:if><c:if test="${not empty f.max}"> max="${f.max}"</c:if><c:if test="${not empty f.step}"> step="${f.step}"</c:if><c:if test="${not empty f.minlength}"> minlength="${f.minlength}"</c:if><c:if test="${not empty f.accept}"> accept="<c:out value='${f.accept}'/>"</c:if><c:if test="${not empty f.autocomplete}"> autocomplete="${f.autocomplete}"</c:if>${not empty f.error ? ' aria-invalid="true"' : ''}></c:otherwise>
      </c:choose>
      <c:if test="${not empty f.hint}"><span class="mh-hint"><c:out value="${f.hint}"/></span></c:if>
      <c:if test="${not empty f.error}"><span class="mh-error-text"><c:out value="${f.error}"/></span></c:if>
    </div>
  </c:otherwise>
</c:choose>
