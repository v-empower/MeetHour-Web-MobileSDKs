<%@ tag pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ attribute name="key" required="true" %>
<%@ attribute name="href" required="true" %>
<%@ attribute name="label" required="true" %>
<%@ attribute name="current" required="false" %>
<a href="${href}"${key == current ? ' aria-current="page"' : ''}><i class="mh-ico mh-ico-${key}" aria-hidden="true"></i>${label}</a>
