FROM node:24 AS buildStage

ENV TERM=xterm \
    HOME=/srv/package

WORKDIR ${HOME}

USER root

COPY ./package.json ${HOME}/package.json
COPY ./package-lock.json ${HOME}/package-lock.json

RUN cd ${HOME} \
    && npm install

COPY ./lib ${HOME}/lib
COPY ./bin ${HOME}/bin

RUN npm prune --production

# Exposed Docker Image
FROM node:24-slim

MAINTAINER Erik Hage <ehage4@gmail.com>
LABEL "Description" = "recipes-service"

USER root

ENV HOME=/srv/package \
    NODE=node

RUN mkdir -p /srv/package \
  && mkdir -p /srv/utils

WORKDIR ${HOME}

# data holds the saved copy of the recipes. Mount a volume there, or a new
# container starts without one
RUN mkdir -p ${HOME}/logs ${HOME}/data \
  && chown -R ${NODE}:${NODE} ${HOME}/logs ${HOME}/data

COPY --from=buildStage ${HOME}/node_modules ${HOME}/node_modules
COPY ./package.json ${HOME}/
COPY ./package-lock.json ${HOME}/
COPY ./lib ${HOME}/lib
COPY ./bin ${HOME}/bin

RUN chown -R ${NODE}:${NODE} /srv

ENV SERVICE_3000_NAME=recipes-service

# Production logs only warnings and errors. Set LOG_LEVEL when you run the
# container to change this
ENV LOG_LEVEL=warn

EXPOSE 3000

USER ${NODE}

# Reports whether the process is serving; it restarts nothing by itself. The
# slim image has no curl or wget, so node asks. The route touches neither
# GitHub nor the recipe cache
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/recipes-service/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

# node, not npm, is PID 1, so the stop signal reaches the handler in bin/server
CMD [ "node", "bin/server" ]
