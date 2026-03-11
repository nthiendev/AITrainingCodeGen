using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using SalutarySearch.Models;
using SalutarySearch.Services;
using System.Data;

namespace SalutarySearch.Controllers;

[ApiController]
[Route("api")]
public class ContactsController : ControllerBase
{
    private readonly DatabaseService _db;
    private readonly ILogger<ContactsController> _logger;

    private static readonly HashSet<string> AllowedSortCols = new(StringComparer.OrdinalIgnoreCase)
    {
        "pid", "full_name", "work_email", "job_function", "job_start_date",
        "job_level", "job_title", "org_name", "address1_city", "address1_state", "compensation"
    };

    public ContactsController(DatabaseService db, ILogger<ContactsController> logger)
    {
        _db     = db;
        _logger = logger;
    }

    /* ── HEALTH ── */
    [HttpGet("health")]
    public async Task<IActionResult> Health()
    {
        try
        {
            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("SELECT @@VERSION AS version", conn);
            var version = (string?)await cmd.ExecuteScalarAsync();
            return Ok(new { status = "ok", version });
        }
        catch (Exception ex)
        {
            return StatusCode(503, new { status = "error", message = ex.Message });
        }
    }

    /* ── DEBUG ── */
    [HttpGet("debug/tables")]
    public async Task<IActionResult> DebugTables()
    {
        try
        {
            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                "SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_NAME", conn);
            return Ok(await ReadAllAsync(cmd));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpGet("debug/columns/{table}")]
    public async Task<IActionResult> DebugColumns(string table)
    {
        try
        {
            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, CHARACTER_MAXIMUM_LENGTH " +
                "FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME=@tbl ORDER BY ORDINAL_POSITION", conn);
            cmd.Parameters.Add(new SqlParameter("@tbl", SqlDbType.NVarChar, 200) { Value = table });
            return Ok(await ReadAllAsync(cmd));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpGet("debug/sample")]
    public async Task<IActionResult> DebugSample()
    {
        try
        {
            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("SELECT TOP 3 * FROM [dbo].[tbl_contact]", conn);
            return Ok(await ReadAllAsync(cmd));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    /* ── DROPDOWNS ── */
    [HttpGet("contacts/departments")]
    public async Task<IActionResult> GetDepartments()
        => await GetDistinctColumn("job_function");

    [HttpGet("contacts/grades")]
    public async Task<IActionResult> GetGrades()
        => await GetDistinctColumn("job_level");

    [HttpGet("contacts/industries")]
    public async Task<IActionResult> GetIndustries()
        => await GetDistinctColumn("industry");

    private async Task<IActionResult> GetDistinctColumn(string column)
    {
        try
        {
            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                $"SELECT DISTINCT [{column}] AS val FROM [dbo].[tbl_contact] " +
                $"WHERE [{column}] IS NOT NULL AND [{column}]<>'' ORDER BY [{column}]", conn);
            var results = new List<string>();
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
                results.Add(reader.GetString(0));
            return Ok(results);
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    /* ── SEARCH ── */
    [HttpPost("contacts/search")]
    public async Task<IActionResult> Search([FromBody] SearchRequest request)
    {
        try
        {
            var safeCol = AllowedSortCols.Contains(request.SortCol) ? request.SortCol : "pid";
            var safeDir = string.Equals(request.SortDir, "desc", StringComparison.OrdinalIgnoreCase) ? "DESC" : "ASC";
            var size    = Math.Min(Math.Max(request.PageSize, 1), 200);
            var offset  = (Math.Max(request.Page, 1) - 1) * size;

            var conditions = new List<string>();
            var parameters = new List<SqlParameter>();

            if (!string.IsNullOrWhiteSpace(request.ContactID))
            {
                conditions.Add("CAST(pid AS NVARCHAR(50)) LIKE '%' + @pid + '%'");
                parameters.Add(new SqlParameter("@pid", SqlDbType.NVarChar, 50) { Value = request.ContactID.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.Name))
            {
                conditions.Add("(full_name LIKE '%'+@name+'%' OR first_name LIKE '%'+@name+'%' OR last_name LIKE '%'+@name+'%')");
                parameters.Add(new SqlParameter("@name", SqlDbType.NVarChar, 200) { Value = request.Name.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.Email))
            {
                conditions.Add("(work_email LIKE '%'+@email+'%' OR personal_email LIKE '%'+@email+'%')");
                parameters.Add(new SqlParameter("@email", SqlDbType.NVarChar, 200) { Value = request.Email.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.JobFunction))
            {
                conditions.Add("job_function = @jobFunction");
                parameters.Add(new SqlParameter("@jobFunction", SqlDbType.NVarChar, 255) { Value = request.JobFunction.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.JobLevel))
            {
                conditions.Add("job_level = @jobLevel");
                parameters.Add(new SqlParameter("@jobLevel", SqlDbType.NVarChar, 255) { Value = request.JobLevel.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.OrgName))
            {
                conditions.Add("org_name LIKE '%'+@orgName+'%'");
                parameters.Add(new SqlParameter("@orgName", SqlDbType.NVarChar, 512) { Value = request.OrgName.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.City))
            {
                conditions.Add("address1_city LIKE '%'+@city+'%'");
                parameters.Add(new SqlParameter("@city", SqlDbType.NVarChar, 512) { Value = request.City.Trim() });
            }
            if (!string.IsNullOrWhiteSpace(request.State))
            {
                var st = request.State.Trim().ToUpper();
                if (st.Length > 2) st = st[..2];
                conditions.Add("address1_state = @state");
                parameters.Add(new SqlParameter("@state", SqlDbType.VarChar, 2) { Value = st });
            }
            if (!string.IsNullOrWhiteSpace(request.Industry))
            {
                conditions.Add("industry LIKE '%'+@industry+'%'");
                parameters.Add(new SqlParameter("@industry", SqlDbType.NVarChar, 512) { Value = request.Industry.Trim() });
            }

            var where = conditions.Count > 0 ? "WHERE " + string.Join(" AND ", conditions) : "";

            await using var conn = _db.CreateConnection();
            await conn.OpenAsync();

            // Count
            await using var countCmd = new SqlCommand(
                $"SELECT COUNT(*) FROM [dbo].[tbl_contact] {where}", conn);
            foreach (var p in parameters) countCmd.Parameters.Add(CloneParam(p));
            var total = (int)(await countCmd.ExecuteScalarAsync() ?? 0);

            // Data
            await using var dataCmd = new SqlCommand($"""
                SELECT
                    pid,
                    ISNULL(full_name, LTRIM(ISNULL(first_name,'') + ' ' + ISNULL(last_name,''))) AS full_name,
                    first_name, last_name, work_email, personal_email,
                    phone_1_dd, phone_mobile, job_title, job_function, job_level,
                    job_start_date, org_name, org_domain,
                    address1_city, address1_state, compensation, industry, linkedin_url
                FROM [dbo].[tbl_contact]
                {where}
                ORDER BY [{safeCol}] {safeDir}
                OFFSET @offset ROWS FETCH NEXT @size ROWS ONLY
                """, conn);

            foreach (var p in parameters) dataCmd.Parameters.Add(CloneParam(p));
            dataCmd.Parameters.Add(new SqlParameter("@offset", SqlDbType.Int) { Value = offset });
            dataCmd.Parameters.Add(new SqlParameter("@size",   SqlDbType.Int) { Value = size });

            var data = await ReadAllAsync(dataCmd);

            return Ok(new { total, page = request.Page, pageSize = size, data });
        }
        catch (Exception ex)
        {
            _logger.LogError("[/api/contacts/search] {Message}", ex.Message);
            return StatusCode(500, new { error = "Query failed", detail = ex.Message });
        }
    }

    /* ── HELPERS ── */
    private static SqlParameter CloneParam(SqlParameter p) =>
        new SqlParameter(p.ParameterName, p.SqlDbType, p.Size) { Value = p.Value };

    private static async Task<List<Dictionary<string, object?>>> ReadAllAsync(SqlCommand cmd)
    {
        var results = new List<Dictionary<string, object?>>();
        await using var reader = await cmd.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            var row = new Dictionary<string, object?>();
            for (int i = 0; i < reader.FieldCount; i++)
                row[reader.GetName(i)] = reader.IsDBNull(i) ? null : reader.GetValue(i);
            results.Add(row);
        }
        return results;
    }
}
