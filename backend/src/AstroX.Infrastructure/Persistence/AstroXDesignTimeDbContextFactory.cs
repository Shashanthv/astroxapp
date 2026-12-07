using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace AstroX.Infrastructure.Persistence;

public sealed class AstroXDesignTimeDbContextFactory : IDesignTimeDbContextFactory<AstroXDbContext>
{
    public AstroXDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__PostgreSQL")
                               ?? "Host=localhost;Port=5432;Database=astrox_business_suite;Username=postgres";

        var optionsBuilder = new DbContextOptionsBuilder<AstroXDbContext>();
        optionsBuilder.UseNpgsql(connectionString, npgsql =>
            npgsql.MigrationsAssembly(typeof(AstroXDbContext).Assembly.FullName));

        return new AstroXDbContext(optionsBuilder.Options);
    }
}
