package io.meethour.example.web;

import java.io.IOException;

import io.meethour.example.Ctx;
import io.meethour.example.Page;
import io.meethour.example.Router;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.MultipartConfig;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** Every page: builds the page model and renders it with /WEB-INF/jsp/page.jsp. */
@WebServlet(urlPatterns = {"", "/settings", "/meetings", "/schedule", "/join", "/contacts", "/hosts", "/recordings",
    "/transcriptions", "/analytics", "/webinars", "/subscription", "/notifications", "/webhooks", "/explorer"})
@MultipartConfig(maxFileSize = 5 * 1024 * 1024)
public class AppServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;

    @Override
    protected void service(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        req.setCharacterEncoding("UTF-8");
        String name = req.getServletPath().replaceFirst("^/", "");
        Page page = Router.handle(name, new Ctx(req));
        if (!page.redirectTo().isEmpty()) {
            resp.sendRedirect(req.getContextPath() + "/" + page.redirectTo());
            return;
        }
        if (page.isDownload()) {
            resp.setContentType(page.str("downloadType"));
            resp.setHeader("Content-Disposition", "attachment; filename=\"" + page.str("downloadName") + "\"");
            resp.getOutputStream().write(page.str("downloadContent").getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return;
        }
        resp.setContentType("text/html; charset=UTF-8");
        req.setAttribute("page", page);
        req.getRequestDispatcher("/WEB-INF/jsp/page.jsp").forward(req, resp);
    }
}
