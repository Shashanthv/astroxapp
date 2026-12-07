using AstroX.Application.Services.Contracts;
using FluentValidation;

namespace AstroX.Application.Services.Validators;

public sealed class SaveServiceRequestValidator : AbstractValidator<SaveServiceRequest>
{
    public SaveServiceRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Category).NotEmpty().MaximumLength(100);
        RuleFor(x => x.ShortDescription).NotEmpty().MaximumLength(500);
        RuleFor(x => x.BasePrice).GreaterThanOrEqualTo(0);
        RuleFor(x => x.DiscountPercentage).InclusiveBetween(0, 100);
        RuleFor(x => x.GstPercentage).InclusiveBetween(0, 100);

        RuleForEach(x => x.Packages).ChildRules(pkg =>
        {
            pkg.RuleFor(p => p.PackageName).NotEmpty().MaximumLength(150);
            pkg.RuleFor(p => p.Price).GreaterThanOrEqualTo(0);
            pkg.RuleFor(p => p.DiscountPercentage).InclusiveBetween(0, 100);
        });
    }
}
