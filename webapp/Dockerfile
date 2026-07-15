# The Hello Room — container image.
#
# The app is pure static files, so the image is just nginx plus the
# public/ directory. nginx-unprivileged is the official nginx image
# reworked to run as a non-root user (uid 101) out of the box — if the
# server were ever compromised, the process has no root privileges to
# escalate from. The alpine base keeps the final image around ~15 MB.
FROM nginxinc/nginx-unprivileged:1.29-alpine

# Server config (ports, security headers, CSP) — documented in the file.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# The entire application.
COPY public/ /usr/share/nginx/html/

# Unprivileged port; matches `listen 8080` in nginx.conf and the default
# expected by Cloud Run-style platforms.
EXPOSE 8080

# Mark the container unhealthy if nginx stops answering; /healthz is
# defined in nginx.conf. wget ships with the alpine base (busybox).
HEALTHCHECK --interval=30s --timeout=3s \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
