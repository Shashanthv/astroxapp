using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AstroX.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ClearAllServices : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DELETE FROM lead_interested_services;
                DELETE FROM client_services;
                UPDATE quotation_items SET "ServiceId" = NULL, "ServicePackageId" = NULL;
                UPDATE invoice_items SET "ServiceId" = NULL;
                DELETE FROM service_packages;
                DELETE FROM services;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
