# Maximo MCP Server Setup Guide

## Overview

This guide explains how to set up and use the Maximo MCP (Model Context Protocol) server to interact with your Maximo MAS Fyre instance through AI assistants like Claude.

## What is MCP?

MCP (Model Context Protocol) allows AI assistants to connect to external systems and data sources. With this Maximo MCP server, you can:

- Query job plans from Maximo
- Get connection status
- Discover API endpoints
- Access job plan data through natural language

## Prerequisites

1. **Node.js 18+** installed
2. **npm or yarn** package manager
3. **Maximo instance** with API access
4. **Maximo API key** with appropriate permissions

## Installation Steps

### Step 1: Install Dependencies

```bash
npm install
```

### Step 2: Build the Project

```bash
npm run build
```

### Step 3: Configure Environment Variables

Set the following environment variables:

```bash
export MAXIMO_BASE_URL="https://your-maximo-instance.com"
export MAXIMO_API_KEY="your-api-key-here"
```

Or on Windows:
```powershell
$env:MAXIMO_BASE_URL="https://your-maximo-instance.com"
$env:MAXIMO_API_KEY="your-api-key-here"
```

### Step 4: Configure MCP Client

For Claude Desktop or Bob, add to your MCP settings:

```json
{
  "mcpServers": {
    "maximo-jobplan": {
      "command": "node",
      "args": ["C:/path/to/maximo-jobplan-server/build/index.js"],
      "env": {
        "MAXIMO_BASE_URL": "https://your-maximo-instance.com",
        "MAXIMO_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

### Step 5: Restart Your MCP Client

Restart Claude Desktop or Bob to load the new MCP server.

## Available MCP Tools

### 1. import_jobplans
Import job plans from CSV data into Maximo.

**Usage**: "Import job plans from the CSV file"

**Parameters**:
- `csv_data` (required): CSV data with job plans
- `skip_existing` (optional): Skip existing job plans (default: true)

### 2. list_jobplans
List job plans from Maximo with optional filtering.

**Usage**: 
- "Show me all job plans"
- "List HVAC job plans"

**Parameters**:
- `page_size` (optional): Number of results (default: 50)
- `filter` (optional): OSLC filter query

### 3. get_jobplan
Get detailed information about a specific job plan.

**Usage**: "Get details for job plan HVAC-PM-001"

**Parameters**:
- `jpnum` (required): Job plan number

### 4. delete_jobplan
Delete a job plan by number.

**Usage**: "Delete job plan TEST-001"

**Parameters**:
- `jpnum` (required): Job plan number to delete

## Example Interactions

### Example 1: Import Job Plans
**You**: "Import the job plans from jobplanMaximo.csv"

**Response**: 
```json
{
  "total": 20,
  "created": 18,
  "skipped": 2,
  "failed": 0,
  "details": [...]
}
```

### Example 2: Query Job Plans
**You**: "Show me all HVAC job plans"

**Response**:
```json
{
  "count": 2,
  "jobplans": [
    {
      "jpnum": "HVAC-PM-001",
      "description": "Quarterly HVAC System Inspection",
      "status": "ACTIVE",
      "jobtype": "PM",
      "duration": 4.0
    }
  ]
}
```

## Troubleshooting

### Issue: MCP Server Not Starting

**Check**:
1. Node.js is installed and in PATH
2. All dependencies are installed: `npm install`
3. Project is built: `npm run build`
4. File paths in config are correct

**Solution**:
```bash
# Verify Node.js
node --version

# Reinstall dependencies
npm install

# Rebuild project
npm run build
```

### Issue: Connection Fails

**Check**:
1. Maximo URL is accessible
2. API key is correct
3. API key has proper permissions
4. Network connectivity

**Solution**:
Test the connection manually:
```bash
curl -H "apikey: YOUR_API_KEY" \
  "https://your-maximo-instance.com/maximo/api/os/MXAPIJOBPLAN?oslc.pageSize=1"
```

### Issue: Tools Not Appearing

**Check**:
1. MCP server is configured correctly
2. Client was restarted after configuration
3. Check client logs for errors

**Solution**:
- Restart the MCP client
- Check Developer Console for MCP errors
- Verify JSON syntax in config file

## Security Considerations

⚠️ **Important Security Notes**:

1. **API Key Storage**: Store API keys securely:
   - Use environment variables
   - Use secure credential storage
   - Never commit API keys to version control

2. **SSL Verification**: Currently disabled for development. Enable for production:
   ```typescript
   httpsAgent: new https.Agent({
     rejectUnauthorized: true  // Enable SSL verification
   })
   ```

3. **Access Control**: Ensure only authorized users can access the MCP server configuration

## Extending the MCP Server

### Adding New Tools

Edit `src/index.ts` to add new tools:

```typescript
{
  name: "your_new_tool",
  description: "Description of what it does",
  inputSchema: {
    type: "object",
    properties: {
      param1: {
        type: "string",
        description: "Parameter description"
      }
    },
    required: ["param1"]
  }
}
```

Then implement the handler in the `CallToolRequestSchema` handler.

## Support

- **MCP Documentation**: https://modelcontextprotocol.io/
- **Maximo Documentation**: https://www.ibm.com/docs/en/maximo-manage
- **GitHub Issues**: Report issues on the project repository
