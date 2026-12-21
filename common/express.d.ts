declare namespace Express {
  type User = Express.User & { uuid: string };
}

declare module "*.css" {
    const content: Record<string, string>;
    export default content;
}