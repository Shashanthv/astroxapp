using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using AstroX.Application.Documents.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class DocumentIntegrationTests(AstroXWebApplicationFactory factory)
    : IClassFixture<AstroXWebApplicationFactory>
{
    [Fact]
    public async Task Documents_Upload_Versioning_Download_Search_And_Rbac_Work_EndToEnd()
    {
        using var adminClient = factory.CreateClient();
        var adminToken = await LoginAsync(
            adminClient,
            AstroXWebApplicationFactory.AdminEmail,
            AstroXWebApplicationFactory.AdminPassword);
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        using var empClient = factory.CreateClient();
        var empToken = await LoginAsync(
            empClient,
            AstroXWebApplicationFactory.EmployeeEmail,
            AstroXWebApplicationFactory.EmployeePassword);
        empClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", empToken);

        // 1. Unsupported file type rejected cleanly
        using var badForm = new MultipartFormDataContent();
        var badBytes = new ByteArrayContent(Encoding.UTF8.GetBytes("bad"));
        badBytes.Headers.ContentType = new MediaTypeHeaderValue("application/x-msdownload");
        badForm.Add(badBytes, "file", "malware.exe");
        var badRes = await empClient.PostAsync("/api/v1/documents/upload", badForm);
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);

        // 2. Admin uploads a confidential company PDF
        var adminPayloadBytes = Encoding.UTF8.GetBytes("%PDF-1.4\nAstroX Company Playbook\n");
        using var adminForm = new MultipartFormDataContent();
        var adminFile = new ByteArrayContent(adminPayloadBytes);
        adminFile.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        adminForm.Add(adminFile, "file", "company-playbook.pdf");
        adminForm.Add(new StringContent(DocumentFolderCategory.CompanyDocuments.ToString()), "folderCategory");
        adminForm.Add(new StringContent("Internal Q4 marketing playbook"), "description");

        var adminUploadRes = await adminClient.PostAsync("/api/v1/documents/upload", adminForm);
        Assert.Equal(HttpStatusCode.Created, adminUploadRes.StatusCode);
        var adminDoc = await adminUploadRes.Content.ReadFromJsonAsync<DocumentDto>();
        Assert.NotNull(adminDoc);
        Assert.Equal(1, adminDoc!.Version);
        Assert.True(adminDoc.IsPreviewable);

        // 3. Employee without documents.view.company cannot download admin's unshared CompanyDocuments file
        var empForbiddenDownload = await empClient.GetAsync($"/api/v1/documents/{adminDoc.Id}/download");
        Assert.Equal(HttpStatusCode.Forbidden, empForbiddenDownload.StatusCode);

        // 4. Employee creates a client and attaches two versions of a contract PDF
        var clientRes = await empClient.PostAsJsonAsync("/api/v1/clients", new
        {
            businessName = "Nebula Brands",
            contactPerson = "Rhea",
            mobileNumber = "9822001122",
            whatsAppNumber = "9822001122",
            email = "rhea@nebulabrands.in",
            industry = "D2C",
            clientStatus = ClientStatus.Active
        });
        clientRes.EnsureSuccessStatusCode();
        using var clientJson = JsonDocument.Parse(await clientRes.Content.ReadAsStringAsync());
        var clientId = clientJson.RootElement.GetProperty("id").GetGuid();

        var v1Bytes = Encoding.UTF8.GetBytes("%PDF-1.4\nNebula Retainer v1");
        using var empForm1 = new MultipartFormDataContent();
        var f1 = new ByteArrayContent(v1Bytes);
        f1.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        empForm1.Add(f1, "file", "nebula-retainer.pdf");
        empForm1.Add(new StringContent(DocumentFolderCategory.Clients.ToString()), "folderCategory");
        empForm1.Add(new StringContent("Client"), "entityType");
        empForm1.Add(new StringContent(clientId.ToString()), "entityId");
        var empUp1 = await empClient.PostAsync("/api/v1/documents/upload", empForm1);
        Assert.Equal(HttpStatusCode.Created, empUp1.StatusCode);
        var v1Doc = await empUp1.Content.ReadFromJsonAsync<DocumentDto>();
        Assert.Equal(1, v1Doc!.Version);

        var v2Bytes = Encoding.UTF8.GetBytes("%PDF-1.4\nNebula Retainer v2 Signed");
        using var empForm2 = new MultipartFormDataContent();
        var f2 = new ByteArrayContent(v2Bytes);
        f2.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        empForm2.Add(f2, "file", "nebula-retainer.pdf");
        empForm2.Add(new StringContent(DocumentFolderCategory.Clients.ToString()), "folderCategory");
        empForm2.Add(new StringContent("Client"), "entityType");
        empForm2.Add(new StringContent(clientId.ToString()), "entityId");
        var empUp2 = await empClient.PostAsync("/api/v1/documents/upload", empForm2);
        Assert.Equal(HttpStatusCode.Created, empUp2.StatusCode);
        var v2Doc = await empUp2.Content.ReadFromJsonAsync<DocumentDto>();
        Assert.Equal(2, v2Doc!.Version);

        // 5. Employee can download & preview their permitted document with exact bytes
        var dlRes = await empClient.GetAsync($"/api/v1/documents/{v2Doc.Id}/download");
        dlRes.EnsureSuccessStatusCode();
        var dlBytes = await dlRes.Content.ReadAsByteArrayAsync();
        Assert.Equal(v2Bytes, dlBytes);

        // 6. Employee without documents.manage cannot rename or delete
        var forbiddenRename = await empClient.PatchAsJsonAsync($"/api/v1/documents/{v2Doc.Id}/rename", new
        {
            fileName = "tampered.pdf"
        });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenRename.StatusCode);

        // 7. Admin renames, searches history, and deletes v1
        var renameRes = await adminClient.PatchAsJsonAsync($"/api/v1/documents/{v2Doc.Id}/rename", new
        {
            fileName = "nebula-retainer-signed.pdf",
            description = "Signed copy"
        });
        renameRes.EnsureSuccessStatusCode();
        var renamed = await renameRes.Content.ReadFromJsonAsync<DocumentDto>();
        Assert.Equal("nebula-retainer-signed.pdf", renamed!.FileName);

        var history = await adminClient.GetFromJsonAsync<List<DocumentDto>>("/api/v1/documents/history");
        Assert.NotNull(history);
        Assert.Contains(history!, d => d.Id == v2Doc.Id);

        var delRes = await adminClient.DeleteAsync($"/api/v1/documents/{v1Doc.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delRes.StatusCode);
    }

    private static async Task<string> LoginAsync(HttpClient client, string email, string password)
    {
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password });
        res.EnsureSuccessStatusCode();
        using var json = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("accessToken").GetString()!;
    }
}
