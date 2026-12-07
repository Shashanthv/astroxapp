using AstroX.Application.Employees.Contracts;
using AstroX.Domain.Security;
using FluentValidation;

namespace AstroX.Application.Employees.Validators;

public sealed class CreateEmployeeRequestValidator : AbstractValidator<CreateEmployeeRequest>
{
    public CreateEmployeeRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.MobileNumber).NotEmpty().MinimumLength(7).MaximumLength(32);
        RuleFor(x => x.Designation).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Department).NotEmpty().MaximumLength(100);
        RuleFor(x => x.RoleName)
            .NotEmpty()
            .Must(r => string.Equals(r, RoleNames.Admin, StringComparison.OrdinalIgnoreCase) ||
                       string.Equals(r, RoleNames.Employee, StringComparison.OrdinalIgnoreCase))
            .WithMessage("RoleName must be 'Admin' or 'Employee'.");

        RuleFor(x => x.InitialPassword)
            .NotEmpty()
            .MinimumLength(10)
            .MaximumLength(128)
            .Matches("[A-Z]").WithMessage("Password must contain at least one uppercase letter.")
            .Matches("[a-z]").WithMessage("Password must contain at least one lowercase letter.")
            .Matches("[0-9]").WithMessage("Password must contain at least one digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password must contain at least one special character.");
    }
}

public sealed class UpdateEmployeeRequestValidator : AbstractValidator<UpdateEmployeeRequest>
{
    public UpdateEmployeeRequestValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(150);
        RuleFor(x => x.MobileNumber).NotEmpty().MinimumLength(7).MaximumLength(32);
        RuleFor(x => x.Designation).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Department).NotEmpty().MaximumLength(100);
        RuleFor(x => x.RoleName)
            .NotEmpty()
            .Must(r => string.Equals(r, RoleNames.Admin, StringComparison.OrdinalIgnoreCase) ||
                       string.Equals(r, RoleNames.Employee, StringComparison.OrdinalIgnoreCase))
            .WithMessage("RoleName must be 'Admin' or 'Employee'.");
    }
}

public sealed class ResetEmployeeAccessRequestValidator : AbstractValidator<ResetEmployeeAccessRequest>
{
    public ResetEmployeeAccessRequestValidator()
    {
        RuleFor(x => x.NewTemporaryPassword)
            .NotEmpty()
            .MinimumLength(10)
            .MaximumLength(128)
            .Matches("[A-Z]").WithMessage("Password must contain at least one uppercase letter.")
            .Matches("[a-z]").WithMessage("Password must contain at least one lowercase letter.")
            .Matches("[0-9]").WithMessage("Password must contain at least one digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password must contain at least one special character.");
    }
}
