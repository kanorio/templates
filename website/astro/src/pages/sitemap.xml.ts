// src/pages/sitemap.xml.ts
import { proxySeoFile } from "../lib/kanorio-seo";

export const GET = () => proxySeoFile("/sitemap.xml");
