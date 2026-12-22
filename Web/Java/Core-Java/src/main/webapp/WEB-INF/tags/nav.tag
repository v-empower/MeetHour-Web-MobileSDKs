<%@ tag pageEncoding="UTF-8" trimDirectiveWhitespaces="true" %>
<%@ attribute name="key" required="true" %>
<%@ attribute name="href" required="true" %>
<%@ attribute name="label" required="true" %>
<%@ attribute name="current" required="false" %>
<a href="${href}"${key == current ? ' aria-current="page"' : ''}>${label}</a>
