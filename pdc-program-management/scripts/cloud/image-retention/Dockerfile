FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /worker
COPY plan.mjs worker.mjs ./
USER node
ENTRYPOINT ["node","worker.mjs"]
