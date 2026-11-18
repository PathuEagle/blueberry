# Build Stage
FROM node:20-slim AS builder
WORKDIR /app

# Bypass USNA institutional proxy certificate inspection globally
ENV NODE_TLS_REJECT_UNAUTHORIZED=0
ENV NEXT_TELEMETRY_DISABLED=1

# Disable npm strict SSL to prevent certificate chain errors behind the proxy
RUN npm config set strict-ssl false

# Copy package manifests and install dependencies locally
COPY package.json package-lock.json* yarn.lock* pnpm-lock.yaml* ./
RUN npm install

# Copy the rest of the application source code
COPY . .

# Build using npm run build so it uses the local node_modules binary safely
RUN npm run build

# Production Stage
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --gid 1001 --system nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

CMD ["node", "server.js"]