using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using VirtoCommerce.AdminShell.Core;
using VirtoCommerce.AdminShell.Data.Services;
using VirtoCommerce.Platform.Core.Settings;
using Xunit;
using Settings = VirtoCommerce.AdminShell.Core.ModuleConstants.Settings;

namespace VirtoCommerce.AdminShell.Tests;

/// <summary>The branding service: which theme ids it accepts as the default and as theme files</summary>
public sealed class BrandingServiceTests : IDisposable
{
    private readonly string _themesFolder = Directory.CreateTempSubdirectory("admin-shell-themes").FullName;
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());

    public void Dispose()
    {
        _cache.Dispose();
        Directory.Delete(_themesFolder, recursive: true);
    }

    private void ThemeFile(string id, string json = "{}") => File.WriteAllText(Path.Combine(_themesFolder, $"{id}.json"), json);

    private BrandingService Create(string defaultTheme = null)
    {
        var settings = new Mock<ISettingsManager>();
        settings
            .Setup(x => x.GetObjectSettingsAsync(It.IsAny<IEnumerable<string>>(), It.IsAny<string>(), It.IsAny<string>()))
            .ReturnsAsync((IEnumerable<string> names, string _, string _) => Settings.BrandingSettings
                .Where(x => names.Contains(x.Name))
                .Select(x => new ObjectSettingEntry(x) { Value = x.Name == Settings.DefaultTheme.Name ? defaultTheme : null })
                .ToList());

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string> { [ModuleConstants.ThemesPathKey] = _themesFolder })
            .Build();

        return new BrandingService(settings.Object, configuration, Mock.Of<IWebHostEnvironment>(), _cache, NullLogger<BrandingService>.Instance);
    }

    [Theory]
    [InlineData("warm", "warm")]
    [InlineData("glass", "glass")]
    [InlineData("acme", "acme")]
    [InlineData("missing", "virto")]
    public async Task Default_theme_is_a_built_in_one_or_a_theme_file(string setting, string expected)
    {
        ThemeFile("acme");

        var branding = await Create(setting).GetBrandingAsync();

        Assert.Equal(expected, branding.Theme.Default);
    }

    [Fact]
    public void A_theme_file_does_not_replace_a_built_in_theme()
    {
        foreach (var id in ModuleConstants.BuiltInThemes)
        {
            ThemeFile(id);
        }
        ThemeFile("acme");

        Assert.Equal(["acme"], Create().GetThemes().Select(x => x.Id));
    }

    [Theory]
    [InlineData("warm", "warm")]
    [InlineData("glass", "indigo")]
    public void Glass_is_not_a_base_for_a_theme_file(string themeBase, string expected)
    {
        ThemeFile("acme", $$"""{ "base": "{{themeBase}}" }""");

        Assert.Equal(expected, Assert.Single(Create().GetThemes()).Base);
    }
}
