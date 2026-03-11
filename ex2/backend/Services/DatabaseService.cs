using Microsoft.Data.SqlClient;
using System.Net;
using System.Net.Sockets;

namespace SalutarySearch.Services;

public class DatabaseService
{
    private readonly string _connectionString;
    private readonly ILogger<DatabaseService> _logger;
    private readonly string _host;
    private readonly string _instance;
    private readonly int? _port;
    private readonly string _database;

    public DatabaseService(IConfiguration config, ILogger<DatabaseService> logger)
    {
        _logger = logger;

        _host     = config["Database:Host"]     ?? Environment.GetEnvironmentVariable("DB_HOST")     ?? "salarysql58";
        _instance = config["Database:Instance"] ?? Environment.GetEnvironmentVariable("DB_INSTANCE") ?? "SQL2017RESEARCH";
        _database = config["Database:Name"]     ?? Environment.GetEnvironmentVariable("DB_NAME")     ?? "Salutary";

        var portStr = config["Database:Port"] ?? Environment.GetEnvironmentVariable("DB_PORT") ?? "";
        _port = int.TryParse(portStr, out var p) && p > 0 ? p : null;

        var user     = config["Database:User"]     ?? Environment.GetEnvironmentVariable("DB_USER")     ?? "CompReadOnly";
        var password = config["Database:Password"] ?? Environment.GetEnvironmentVariable("DB_PASSWORD") ?? "";

        var server = _port.HasValue ? $"{_host},{_port}" : $"{_host}\\{_instance}";

        _connectionString =
            $"Server={server};Database={_database};User Id={user};Password={password};" +
            "Encrypt=False;TrustServerCertificate=True;Connect Timeout=30;Command Timeout=30;";
    }

    public SqlConnection CreateConnection() => new SqlConnection(_connectionString);

    public async Task RunDiagnosticsAsync()
    {
        _logger.LogInformation(new string('=', 70));
        _logger.LogInformation("Mode   : {Mode}", _port.HasValue
            ? $"Static port ({_host},{_port})"
            : $"Named instance ({_host}\\{_instance}) — requires SQL Browser on UDP 1434");
        _logger.LogInformation("Target : {Database}", _database);
        _logger.LogInformation(new string('=', 70));

        // DNS
        string resolvedIp = _host;
        try
        {
            var addresses = await Dns.GetHostAddressesAsync(_host);
            foreach (var addr in addresses)
                _logger.LogInformation("DNS    : {Host} → {IP}", _host, addr);
            if (addresses.Length > 0)
                resolvedIp = addresses[0].ToString();
            else
                _logger.LogWarning("DNS    : No addresses returned for {Host}", _host);
        }
        catch (Exception ex)
        {
            _logger.LogError("DNS    : FAILED to resolve {Host} — {Message}", _host, ex.Message);
        }

        // TCP probe
        int probePort = _port ?? 1433;
        var tcpOk = await TcpProbeAsync(resolvedIp, probePort, timeoutMs: 5000);
        _logger.LogInformation("TCP    : {IP}:{Port} → {Result}", resolvedIp, probePort, tcpOk ? "OPEN" : "UNREACHABLE");

        if (!_port.HasValue)
        {
            // Also probe SQL Browser UDP 1434
            _logger.LogInformation("NOTE   : Named instance mode needs SQL Browser (UDP 1434) on the server.");
            _logger.LogInformation("TIP    : If TCP 1433 is OPEN but connection still fails, set Database:Port");
            _logger.LogInformation("         in appsettings.json to the actual SQL Server port (e.g. 1433)");
            _logger.LogInformation("         and restart — this bypasses SQL Browser entirely.");
        }

        _logger.LogInformation(new string('=', 70));

        // Attempt connection
        try
        {
            await using var conn = CreateConnection();
            await conn.OpenAsync();
            _logger.LogInformation("DB     : Connected OK");
            await conn.CloseAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError("DB     : Connection FAILED — {Message}", ex.Message);
        }
    }

    private static async Task<bool> TcpProbeAsync(string host, int port, int timeoutMs)
    {
        try
        {
            using var tcp = new TcpClient();
            var connect = tcp.ConnectAsync(host, port);
            await Task.WhenAny(connect, Task.Delay(timeoutMs));
            return tcp.Connected;
        }
        catch { return false; }
    }
}
