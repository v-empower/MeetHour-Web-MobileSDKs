<%@ tag pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ attribute name="a" required="true" type="java.util.Map" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<c:set var="cls">mh-btn<c:if test="${a.sm}"> mh-btn-sm</c:if><c:if test="${not empty a.style}"> mh-btn-${a.style}</c:if></c:set>
<c:choose>
  <c:when test="${not empty a.post}">
    <form method="post" action="<c:out value='${a.post}'/>" style="display:inline"<c:if test="${not empty a.confirm}"> data-mh-confirm="<c:out value='${a.confirm}'/>"</c:if>>
      <c:forEach var="f" items="${a.fields}"><input type="hidden" name="<c:out value='${f.key}'/>" value="<c:out value='${f.value}'/>"></c:forEach>
      <c:forEach var="f" items="${a.multi}"><c:forEach var="v" items="${f.value}"><input type="hidden" name="<c:out value='${f.key}'/>" value="<c:out value='${v}'/>"></c:forEach></c:forEach>
      <c:forEach var="sel" items="${a.selects}"><select class="mh-select" name="<c:out value='${sel.name}'/>" aria-label="<c:out value='${sel.label}'/>" style="width:auto;display:inline-block"><c:forEach var="o" items="${sel.options}"><option value="<c:out value='${o.value}'/>"${o.selected ? ' selected' : ''}><c:out value="${o.label}"/></option></c:forEach></select> </c:forEach>
      <button type="submit" class="${cls}"><c:out value="${a.label}"/></button>
    </form>
  </c:when>
  <c:when test="${not empty a.copy}"><button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<c:out value='${a.copy}'/>">Copy</button></c:when>
  <c:when test="${not empty a.modal}"><button type="button" class="${cls}" data-mh-modal="<c:out value='${a.modal}'/>" onclick="document.getElementById(this.dataset.mhModal).showModal()"><c:out value="${a.label}"/></button></c:when>
  <c:otherwise><a class="${cls}" href="<c:out value='${a.href}'/>"<c:if test="${a.download}"> download target="_blank" rel="noopener"</c:if>><c:if test="${not empty a.icon}"><i class="mh-ico mh-ico-${a.icon}" aria-hidden="true"></i></c:if><c:out value="${a.label}"/></a></c:otherwise>
</c:choose>
