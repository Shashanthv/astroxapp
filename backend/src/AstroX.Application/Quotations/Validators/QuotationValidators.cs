using AstroX.Application.Quotations.Contracts;
using FluentValidation;

namespace AstroX.Application.Quotations.Validators;

public sealed class SaveQuotationRequestValidator : AbstractValidator<SaveQuotationRequest>
{
    public SaveQuotationRequestValidator()
    {
        RuleFor(x => x.ExpiryDate)
            .GreaterThanOrEqualTo(x => x.QuotationDate)
            .WithMessage("ExpiryDate must be on or after QuotationDate.");

        RuleFor(x => x.CustomCharges).GreaterThanOrEqualTo(0);
        RuleFor(x => x.Items).NotEmpty().WithMessage("Quotation must include at least one item.");

        RuleForEach(x => x.Items).ChildRules(item =>
        {
            item.RuleFor(i => i.ItemName).NotEmpty().MaximumLength(200);
            item.RuleFor(i => i.Quantity).GreaterThan(0);
            item.RuleFor(i => i.UnitPrice).GreaterThanOrEqualTo(0);
            item.RuleFor(i => i.DiscountPercentage).InclusiveBetween(0, 100);
            item.RuleFor(i => i.GstPercentage).InclusiveBetween(0, 100);
        });
    }
}
