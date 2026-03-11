namespace SalutarySearch.Models;

public class SearchRequest
{
    public string ContactID   { get; set; } = "";
    public string Name        { get; set; } = "";
    public string Email       { get; set; } = "";
    public string JobFunction { get; set; } = "";
    public string JobLevel    { get; set; } = "";
    public string OrgName     { get; set; } = "";
    public string City        { get; set; } = "";
    public string State       { get; set; } = "";
    public string Industry    { get; set; } = "";
    public int    Page        { get; set; } = 1;
    public int    PageSize    { get; set; } = 10;
    public string SortCol     { get; set; } = "pid";
    public string SortDir     { get; set; } = "asc";
}
