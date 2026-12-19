# Étape 1 : dépendances et voix naturelle (122 Mo, vérifiée par son empreinte)
FROM node:22-bookworm-slim AS preparation
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends bzip2 ca-certificates && rm -rf /var/lib/apt/lists/*
COPY scripts ./scripts
RUN echo '{"type":"module"}' > package.json && node scripts/installer-voix.js
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Étape 2 : l'application
FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=preparation /app/node_modules ./node_modules
COPY --from=preparation /app/modele-voix ./modele-voix
COPY package.json game.js quiz.js voix.js server.js questions.json questions.en.json ./
COPY public ./public
ENV NODE_ENV=production PORT=3210 BUZZY_DATA=/data
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3210
# Le contrôle suit PORT : Coolify le remplace par la valeur de « Ports Exposes ».
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/sante').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.js"]
