using AstroX.Domain.Common;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;

namespace AstroX.Domain.Tests;

public sealed class DomainEntityTests
{
    [Fact]
    public void User_Should_LockOut_After_Five_Failed_Attempts_And_Reset_On_Success()
    {
        var user = User.Create("emp@astroxdigital.com", "hashed", AccountStatus.Active);
        var now = DateTime.UtcNow;

        for (var i = 0; i < 5; i++)
            user.RecordFailedLogin(now);

        Assert.True(user.IsLockedOut(now.AddMinutes(5)));
        Assert.False(user.IsLockedOut(now.AddMinutes(20)));

        user.RecordSuccessfulLogin(now.AddMinutes(20));
        Assert.Equal(0, user.FailedLoginCount);
        Assert.Null(user.LockoutEndAt);
    }

    [Fact]
    public void User_Should_Rotate_SecurityStamp_When_Suspended()
    {
        var user = User.Create("emp@astroxdigital.com", "hashed", AccountStatus.Active);
        var originalStamp = user.SecurityStamp;

        user.ChangeStatus(AccountStatus.Suspended);

        Assert.Equal(AccountStatus.Suspended, user.AccountStatus);
        Assert.NotEqual(originalStamp, user.SecurityStamp);
        Assert.False(user.CanAuthenticate());
    }

    [Fact]
    public void Invoice_Should_Prevent_Modification_After_Issue_And_Track_Payments()
    {
        var actorId = Guid.NewGuid();
        var invoice = new Invoice
        {
            InvoiceNumber = "AX-INV-2026-0001",
            ClientId = Guid.NewGuid(),
            ClientNameSnapshot = "Acme Corp",
            InvoiceDate = DateOnly.FromDateTime(DateTime.UtcNow),
            DueDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(15))
        };

        invoice.Items.Add(new InvoiceItem
        {
            InvoiceId = invoice.Id,
            ItemName = "SEO Services",
            Quantity = 1,
            UnitPrice = 10000m,
            DiscountAmount = 0m,
            TaxableAmount = 10000m,
            GstPercentage = 18m,
            CgstAmount = 900m,
            SgstAmount = 900m,
            IgstAmount = 0m,
            LineTotal = 11800m
        });

        invoice.Issue(actorId);
        Assert.Equal(InvoiceStatus.Issued, invoice.Status);
        Assert.Equal(11800m, invoice.TotalAmount);
        Assert.Equal(11800m, invoice.BalanceDue);

        var ex = Assert.Throws<DomainException>(() => invoice.EnsureDraftForEdit());
        Assert.Equal("invoice.immutable", ex.Code);

        invoice.ApplyPayment(5000m, actorId);
        Assert.Equal(InvoiceStatus.PartiallyPaid, invoice.Status);
        Assert.Equal(6800m, invoice.BalanceDue);

        invoice.ApplyPayment(6800m, actorId);
        Assert.Equal(InvoiceStatus.Paid, invoice.Status);
        Assert.Equal(0m, invoice.BalanceDue);
    }
}
