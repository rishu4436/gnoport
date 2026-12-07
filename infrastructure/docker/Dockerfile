FROM node:24-bookworm-slim
WORKDIR /opt/velport
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node . .
RUN chown node:node /opt/velport
USER node
RUN npm ci && npm run build:api && npm run build:web
