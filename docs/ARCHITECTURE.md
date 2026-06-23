# Maximo Job Plan MCP Server - Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        AI Assistant Layer                        │
│                    (Claude Desktop / Bob)                        │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         │ Natural Language Commands
                         │ ("List all job plans", "Import CSV", etc.)
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Model Context Protocol (MCP)                   │
│                         Transport Layer                          │
│                      (stdio/JSON-RPC)                           │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         │ MCP Protocol Messages
                         │ (tool calls, responses)
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│              Maximo Job Plan MCP Server                         │
│                    (Node.js/TypeScript)                         │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Tool Request Handler                         │  │
│  │  • import_jobplans    • list_jobplans                    │  │
│  │  • get_jobplan        • delete_jobplan                   │  │
│  └──────────────────────────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Business Logic Layer                         │  │
│  │  • CSV Parser         • Job Plan Validator               │  │
│  │  • OSLC Query Builder • Error Handler                    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              HTTP Client (Axios)                          │  │
│  │  • Request Builder    • Response Parser                  │  │
│  │  • Authentication     • SSL Configuration                │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         │ HTTPS/REST API Calls
                         │ (JSON payloads)
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    IBM Maximo REST API                          │
│                  /maximo/api/os/MXAPIJOBPLAN                   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              OSLC Resource Manager                        │  │
│  │  • Query Processing   • CRUD Operations                  │  │
│  │  • Filtering          • Pagination                       │  │
│  └──────────────────────────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Maximo Business Objects                      │  │
│  │  • JOBPLAN            • Validation Rules                 │  │
│  │  • Business Logic     • Workflow Engine                  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                         │                                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Database Layer                               │  │
│  │  • JOBPLAN Table      • Related Tables                   │  │
│  │  • Indexes            • Constraints                      │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. AI Assistant Layer
- **Purpose**: User interface for natural language interactions
- **Components**: Claude Desktop, Bob, or other MCP-compatible clients
- **Responsibilities**:
  - Accept user commands in natural language
  - Translate to MCP tool calls
  - Display formatted responses

### 2. MCP Transport Layer
- **Protocol**: JSON-RPC over stdio
- **Communication**: Bidirectional message passing
- **Message Types**:
  - `tools/list`: Request available tools
  - `tools/call`: Execute a specific tool
  - `resources/list`: List available resources
  - `resources/read`: Read resource content

### 3. Maximo Job Plan MCP Server

#### Tool Request Handler
Processes incoming MCP tool requests and routes to appropriate handlers:

```typescript
┌─────────────────────────────────────────────────────┐
│ Tool: import_jobplans                               │
│ Input: csv_data, skip_existing                      │
│ Output: {total, created, skipped, failed, details}  │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ Tool: list_jobplans                                 │
│ Input: page_size, filter                            │
│ Output: {count, jobplans[]}                         │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ Tool: get_jobplan                                   │
│ Input: jpnum                                        │
│ Output: {jobplan details}                           │
└─────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────┐
│ Tool: delete_jobplan                                │
│ Input: jpnum                                        │
│ Output: {success message}                           │
└─────────────────────────────────────────────────────┘
```

#### Business Logic Layer
- **CSV Parser**: Converts CSV data to structured objects
- **Job Plan Validator**: Ensures data meets Maximo requirements
- **OSLC Query Builder**: Constructs OSLC filter queries
- **Error Handler**: Manages and formats error responses

#### HTTP Client Layer
- **Axios Instance**: Configured with base URL and authentication
- **Request Interceptors**: Add API key to all requests
- **Response Interceptors**: Parse and validate responses
- **SSL Configuration**: Handles certificate validation

### 4. IBM Maximo REST API

#### OSLC Resource Manager
- **Endpoint**: `/maximo/api/os/MXAPIJOBPLAN`
- **Operations**:
  - `GET`: Query and retrieve job plans
  - `POST`: Create new job plans
  - `PATCH`: Update existing job plans
  - `DELETE`: Remove job plans

#### Query Parameters
```
oslc.select=*                    # Select fields
oslc.where=jpnum="HVAC*"        # Filter criteria
oslc.pageSize=50                # Pagination
oslc.orderBy=+jpnum             # Sorting
```

## Data Flow

### Import Job Plans Flow
```
User Command
    ↓
"Import job plans from CSV"
    ↓
MCP Tool Call: import_jobplans
    ↓
Parse CSV → Validate Data
    ↓
For each job plan:
    ↓
Check if exists (GET request)
    ↓
If not exists → Create (POST request)
    ↓
Collect results
    ↓
Return summary to user
```

### List Job Plans Flow
```
User Command
    ↓
"Show me all HVAC job plans"
    ↓
MCP Tool Call: list_jobplans
    ↓
Build OSLC query with filter
    ↓
GET /maximo/api/os/MXAPIJOBPLAN
    ↓
Parse response
    ↓
Format job plan list
    ↓
Return to user
```

## Security Architecture

```
┌─────────────────────────────────────────────────────┐
│              Environment Variables                   │
│  • MAXIMO_BASE_URL                                  │
│  • MAXIMO_API_KEY                                   │
└────────────────┬────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              MCP Server Process                      │
│  • Reads credentials at startup                     │
│  • Never logs sensitive data                        │
│  • Validates all inputs                             │
└────────────────┬────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              HTTPS Communication                     │
│  • TLS 1.2+ encryption                              │
│  • API key in query parameters                      │
│  • Certificate validation (production)              │
└────────────────┬────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              Maximo API Gateway                      │
│  • API key validation                               │
│  • Rate limiting                                    │
│  • Access control                                   │
└─────────────────────────────────────────────────────┘
```

## Error Handling

```
┌─────────────────────────────────────────────────────┐
│              Error Types                             │
├─────────────────────────────────────────────────────┤
│ • Network Errors (timeout, connection refused)      │
│ • Authentication Errors (invalid API key)           │
│ • Validation Errors (invalid data format)           │
│ • Business Logic Errors (duplicate job plan)        │
│ • Maximo Errors (constraint violations)             │
└────────────────┬────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              Error Handler                           │
│  • Catch and classify errors                        │
│  • Extract meaningful messages                      │
│  • Format for user display                          │
│  • Log for debugging                                │
└────────────────┬────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              MCP Error Response                      │
│  {                                                   │
│    "content": [{                                     │
│      "type": "text",                                 │
│      "text": "Error: Job plan already exists"       │
│    }],                                               │
│    "isError": true                                   │
│  }                                                   │
└─────────────────────────────────────────────────────┘
```

## Deployment Architecture

```
┌─────────────────────────────────────────────────────┐
│              Development Environment                 │
│  • Local Node.js runtime                            │
│  • TypeScript compilation                           │
│  • Hot reload with watch mode                       │
└─────────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              Build Process                           │
│  • TypeScript → JavaScript                          │
│  • Type checking                                    │
│  • Generate declarations                            │
└─────────────────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────┐
│              Production Deployment                   │
│  • Compiled JavaScript in build/                    │
│  • Node.js process                                  │
│  • Environment-specific configuration               │
└─────────────────────────────────────────────────────┘
```

## Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Runtime | Node.js 18+ | JavaScript execution environment |
| Language | TypeScript 5.7+ | Type-safe development |
| MCP SDK | @modelcontextprotocol/sdk | MCP protocol implementation |
| HTTP Client | Axios 1.7+ | REST API communication |
| Validation | Zod 3.24+ | Schema validation |
| Build Tool | TypeScript Compiler | Transpilation |

## Performance Considerations

### Optimization Strategies
1. **Connection Pooling**: Reuse HTTP connections
2. **Request Batching**: Group multiple operations
3. **Caching**: Cache frequently accessed data
4. **Pagination**: Limit result set sizes
5. **Async Processing**: Non-blocking I/O operations

### Scalability
- **Stateless Design**: No server-side session state
- **Horizontal Scaling**: Multiple server instances
- **Load Balancing**: Distribute requests
- **Rate Limiting**: Prevent API overload

