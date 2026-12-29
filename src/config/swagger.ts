import { Express, Request, Response } from 'express';
import path from 'path';
import swaggerJsdoc from 'swagger-jsdoc';
import { isProduction } from './env';

const SWAGGER_UI = 'https://unpkg.com/swagger-ui-dist@5';

const swaggerOptions: swaggerJsdoc.Options = {
    definition: {
        openapi: '3.0.3',
        info: {
            title: 'Lucid-AI API',
            version: '1.0.0',
            description: 'API documentation for Lucid-AI',
        },
        servers: [{ url: 'http://localhost:5000', description: 'Development server' }],
        components: {
            securitySchemes: {
                bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            },
        },
        security: [{ bearerAuth: [] }],
    },
    // Sources in development and on Vercel, compiled files when started from dist
    apis: [
        path.join(process.cwd(), 'src/**/*.ts'),
        path.join(__dirname, '../**/*.js'),
    ],
};

const docsPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Lucid-AI API Docs</title>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css" />
  <link rel="icon" href="data:,">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js"></script>
  <script src="/api-docs/init.js"></script>
</body>
</html>`;

const docsScript = `window.ui = SwaggerUIBundle({
  url: '/swagger.json',
  dom_id: '#swagger-ui',
  presets: [SwaggerUIBundle.presets.apis],
  layout: 'BaseLayout'
});`;

const docsPolicy = [
    "default-src 'none'",
    "script-src 'self' https://unpkg.com",
    "style-src 'unsafe-inline' https://unpkg.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
].join('; ');

/** The docs describe every endpoint, so production only serves them when ENABLE_API_DOCS is "true". */
export function mountApiDocs(app: Express): void {
    if (isProduction() && process.env.ENABLE_API_DOCS !== 'true') return;

    let specification: object | undefined;

    app.get('/swagger.json', (_req: Request, res: Response) => {
        specification ??= swaggerJsdoc(swaggerOptions);
        res.json(specification);
    });

    app.get('/api-docs', (_req: Request, res: Response) => {
        res.setHeader('Content-Security-Policy', docsPolicy);
        res.type('html').send(docsPage);
    });

    app.get('/api-docs/init.js', (_req: Request, res: Response) => {
        res.type('js').send(docsScript);
    });
}
