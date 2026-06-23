#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import axios from "axios";

// Get Maximo configuration from environment variables
const MAXIMO_BASE_URL = process.env.MAXIMO_BASE_URL;
const MAXIMO_API_KEY = process.env.MAXIMO_API_KEY;

if (!MAXIMO_BASE_URL || !MAXIMO_API_KEY) {
  throw new Error("MAXIMO_BASE_URL and MAXIMO_API_KEY environment variables are required");
}

// Create axios instance for Maximo API
const maximoApi = axios.create({
  baseURL: MAXIMO_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "Accept": "application/json",
  },
  params: {
    apikey: MAXIMO_API_KEY,
  },
  // Disable SSL verification for development (remove in production)
  httpsAgent: new (await import("https")).Agent({
    rejectUnauthorized: false,
  }),
});

// Define tool input schemas
const ImportJobPlansSchema = z.object({
  csv_data: z.string().describe("CSV data with columns: JPNUM,DESCRIPTION,JPDURATION,STATUS,JOBTYPE,PLUSCJPREVNUM"),
  skip_existing: z.boolean().optional().default(true).describe("Skip job plans that already exist"),
});

const ListJobPlansSchema = z.object({
  page_size: z.number().optional().default(50).describe("Number of job plans to return"),
  filter: z.string().optional().describe("OSLC filter query (e.g., 'jpnum=\"HVAC*\"')"),
});

const GetJobPlanSchema = z.object({
  jpnum: z.string().describe("Job plan number"),
});

const DeleteJobPlanSchema = z.object({
  jpnum: z.string().describe("Job plan number to delete"),
});

// Helper function to parse CSV
function parseCSV(csvData: string): Array<Record<string, string>> {
  const lines = csvData.trim().split("\n");
  const headers = lines[0].split(",").map((h) => h.trim());
  const result: Array<Record<string, string>> = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = values[index] || "";
    });
    result.push(row);
  }

  return result;
}

// Helper function to check if job plan exists
async function checkJobPlanExists(jpnum: string): Promise<boolean> {
  try {
    const response = await maximoApi.get("/maximo/api/os/MXAPIJOBPLAN", {
      params: {
        "oslc.select": "spi:jpnum",
        "oslc.where": `jpnum="${jpnum}"`,
      },
    });
    return response.data["rdfs:member"]?.length > 0;
  } catch (error) {
    return false;
  }
}

// Helper function to create a job plan
async function createJobPlan(jobplanData: Record<string, string>) {
  let jpnum = jobplanData.JPNUM;
  
  // Truncate if exceeds 12 characters
  if (jpnum.length > 12) {
    jpnum = jpnum.substring(0, 12);
  }

  const maximoData = {
    "spi:jpnum": jpnum,
    "spi:description": jobplanData.DESCRIPTION,
    "spi:status": jobplanData.STATUS,
    "spi:jpduration": parseFloat(jobplanData.JPDURATION),
    "spi:jobtype": jobplanData.JOBTYPE,
    "spi:templatetype": "MAINTENANCE",
    "spi:calcmethod": "!STATIC!",
    "spi:calcapplyto": "!HOURS!",
  };

  const response = await maximoApi.post("/maximo/api/os/MXAPIJOBPLAN", maximoData);
  return response.data;
}

// Create MCP server
const server = new Server(
  {
    name: "maximo-jobplan-server",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "import_jobplans",
        description: "Import job plans from CSV data into Maximo. CSV must have columns: JPNUM,DESCRIPTION,JPDURATION,STATUS,JOBTYPE,PLUSCJPREVNUM",
        inputSchema: {
          type: "object",
          properties: {
            csv_data: {
              type: "string",
              description: "CSV data with job plans to import",
            },
            skip_existing: {
              type: "boolean",
              description: "Skip job plans that already exist (default: true)",
              default: true,
            },
          },
          required: ["csv_data"],
        },
      },
      {
        name: "list_jobplans",
        description: "List job plans from Maximo with optional filtering",
        inputSchema: {
          type: "object",
          properties: {
            page_size: {
              type: "number",
              description: "Number of job plans to return (default: 50)",
              default: 50,
            },
            filter: {
              type: "string",
              description: "OSLC filter query (e.g., 'jpnum=\"HVAC*\"')",
            },
          },
        },
      },
      {
        name: "get_jobplan",
        description: "Get details of a specific job plan by number",
        inputSchema: {
          type: "object",
          properties: {
            jpnum: {
              type: "string",
              description: "Job plan number",
            },
          },
          required: ["jpnum"],
        },
      },
      {
        name: "delete_jobplan",
        description: "Delete a job plan by number",
        inputSchema: {
          type: "object",
          properties: {
            jpnum: {
              type: "string",
              description: "Job plan number to delete",
            },
          },
          required: ["jpnum"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    if (request.params.name === "import_jobplans") {
      const args = ImportJobPlansSchema.parse(request.params.arguments);
      
      // Parse CSV
      const jobplans = parseCSV(args.csv_data);
      
      const results = {
        total: jobplans.length,
        created: 0,
        skipped: 0,
        failed: 0,
        details: [] as Array<{ jpnum: string; status: string; message?: string }>,
      };

      // Process each job plan
      for (const jp of jobplans) {
        let jpnum = jp.JPNUM;
        if (jpnum.length > 12) {
          jpnum = jpnum.substring(0, 12);
        }

        try {
          // Check if exists
          if (args.skip_existing && (await checkJobPlanExists(jpnum))) {
            results.skipped++;
            results.details.push({
              jpnum,
              status: "skipped",
              message: "Already exists",
            });
            continue;
          }

          // Create job plan
          await createJobPlan(jp);
          results.created++;
          results.details.push({
            jpnum,
            status: "created",
          });
        } catch (error: any) {
          results.failed++;
          results.details.push({
            jpnum,
            status: "failed",
            message: error.response?.data?.["oslc:Error"]?.["oslc:message"] || error.message,
          });
        }
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(results, null, 2),
          },
        ],
      };
    }

    if (request.params.name === "list_jobplans") {
      const args = ListJobPlansSchema.parse(request.params.arguments);
      
      const params: any = {
        "oslc.select": "spi:jpnum,spi:description,spi:status,spi:jobtype,spi:jpduration",
        "oslc.pageSize": args.page_size,
      };

      if (args.filter) {
        params["oslc.where"] = args.filter;
      }

      const response = await maximoApi.get("/maximo/api/os/MXAPIJOBPLAN", { params });
      
      const jobplans = response.data["rdfs:member"] || [];
      
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              count: jobplans.length,
              jobplans: jobplans.map((jp: any) => ({
                jpnum: jp["spi:jpnum"],
                description: jp["spi:description"],
                status: jp["spi:status"],
                jobtype: jp["spi:jobtype"],
                duration: jp["spi:jpduration"],
              })),
            }, null, 2),
          },
        ],
      };
    }

    if (request.params.name === "get_jobplan") {
      const args = GetJobPlanSchema.parse(request.params.arguments);
      
      const response = await maximoApi.get("/maximo/api/os/MXAPIJOBPLAN", {
        params: {
          "oslc.select": "*",
          "oslc.where": `jpnum="${args.jpnum}"`,
        },
      });

      const jobplans = response.data["rdfs:member"] || [];
      
      if (jobplans.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `Job plan ${args.jpnum} not found`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(jobplans[0], null, 2),
          },
        ],
      };
    }

    if (request.params.name === "delete_jobplan") {
      const args = DeleteJobPlanSchema.parse(request.params.arguments);
      
      // First get the job plan to get its href
      const getResponse = await maximoApi.get("/maximo/api/os/MXAPIJOBPLAN", {
        params: {
          "oslc.select": "spi:jpnum",
          "oslc.where": `jpnum="${args.jpnum}"`,
        },
      });

      const jobplans = getResponse.data["rdfs:member"] || [];
      
      if (jobplans.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `Job plan ${args.jpnum} not found`,
            },
          ],
          isError: true,
        };
      }

      const href = jobplans[0]["rdf:about"];
      await maximoApi.delete(href);

      return {
        content: [
          {
            type: "text",
            text: `Job plan ${args.jpnum} deleted successfully`,
          },
        ],
      };
    }

    return {
      content: [
        {
          type: "text",
          text: `Unknown tool: ${request.params.name}`,
        },
      ],
      isError: true,
    };
  } catch (error: any) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error.message}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Maximo Job Plan MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});

// Made with Bob