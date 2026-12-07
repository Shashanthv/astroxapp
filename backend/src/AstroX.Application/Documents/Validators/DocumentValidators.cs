using AstroX.Application.Documents.Contracts;
using FluentValidation;

namespace AstroX.Application.Documents.Validators;

public sealed class RenameDocumentRequestValidator : AbstractValidator<RenameDocumentRequest>
{
    public RenameDocumentRequestValidator()
    {
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(255);
        RuleFor(x => x.Description).MaximumLength(1000);
    }
}
